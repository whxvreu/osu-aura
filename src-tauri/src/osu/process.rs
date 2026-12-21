#![cfg(windows)]

use std::ffi::c_void;
use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE, HANDLE};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Module32FirstW, Process32FirstW, Process32NextW,
    MODULEENTRY32W, PROCESSENTRY32W, TH32CS_SNAPMODULE, TH32CS_SNAPMODULE32, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::Diagnostics::Debug::ReadProcessMemory;
use windows_sys::Win32::System::Memory::{
    VirtualQueryEx, MEMORY_BASIC_INFORMATION, MEM_COMMIT, PAGE_EXECUTE_READ,
    PAGE_EXECUTE_READWRITE, PAGE_EXECUTE_WRITECOPY, PAGE_GUARD, PAGE_NOACCESS, PAGE_READONLY,
    PAGE_READWRITE, PAGE_WRITECOPY,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, PROCESS_QUERY_INFORMATION, PROCESS_VM_READ,
};

pub struct Process {
    handle: HANDLE,
    pub pid: u32,
    pub base: usize,
    pub size: usize,
    pub exe_path: String,
}

unsafe impl Send for Process {}
unsafe impl Sync for Process {}

impl Drop for Process {
    fn drop(&mut self) {
        unsafe {
            if !self.handle.is_null() {
                CloseHandle(self.handle);
            }
        }
    }
}

fn wide_to_string(buf: &[u16]) -> String {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
}

/// Finds the pid of the first process with the given executable name.
pub fn find_pid(exe_name: &str) -> Option<u32> {
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE || snap.is_null() {
            return None;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut pid = 0u32;
        if Process32FirstW(snap, &mut entry) != 0 {
            loop {
                let name = wide_to_string(&entry.szExeFile);
                if name.eq_ignore_ascii_case(exe_name) {
                    pid = entry.th32ProcessID;
                    break;
                }
                if Process32NextW(snap, &mut entry) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);
        if pid == 0 {
            None
        } else {
            Some(pid)
        }
    }
}

/// Finds the first process with the given executable name and opens it for memory reading.
pub fn find_process(exe_name: &str) -> Option<Process> {
    let pid = find_pid(exe_name)?;
    open_process(pid)
}

fn open_process(pid: u32) -> Option<Process> {
    unsafe {
        let handle = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
        if snap == INVALID_HANDLE_VALUE || snap.is_null() {
            CloseHandle(handle);
            return None;
        }
        let mut me: MODULEENTRY32W = std::mem::zeroed();
        me.dwSize = std::mem::size_of::<MODULEENTRY32W>() as u32;
        if Module32FirstW(snap, &mut me) == 0 {
            CloseHandle(snap);
            CloseHandle(handle);
            return None;
        }
        let base = me.modBaseAddr as usize;
        let size = me.modBaseSize as usize;
        let exe_path = wide_to_string(&me.szExePath);
        CloseHandle(snap);
        Some(Process {
            handle,
            pid,
            base,
            size,
            exe_path,
        })
    }
}

impl Process {
    pub fn find(exe_name: &str) -> Option<Process> {
        find_process(exe_name)
    }

    pub fn read(&self, addr: usize, buf: &mut [u8]) -> bool {
        if addr == 0 || buf.is_empty() {
            return false;
        }
        unsafe {
            let mut read = 0usize;
            let ok = ReadProcessMemory(
                self.handle,
                addr as *const c_void,
                buf.as_mut_ptr() as *mut c_void,
                buf.len(),
                &mut read,
            );
            ok != 0 && read == buf.len()
        }
    }

    fn read_arr<const N: usize>(&self, addr: usize) -> Option<[u8; N]> {
        let mut buf = [0u8; N];
        if self.read(addr, &mut buf) {
            Some(buf)
        } else {
            None
        }
    }

    pub fn read_i16(&self, addr: usize) -> Option<i16> {
        self.read_arr::<2>(addr).map(i16::from_le_bytes)
    }
    pub fn read_u32(&self, addr: usize) -> Option<u32> {
        self.read_arr::<4>(addr).map(u32::from_le_bytes)
    }
    pub fn read_i32(&self, addr: usize) -> Option<i32> {
        self.read_arr::<4>(addr).map(i32::from_le_bytes)
    }
    pub fn read_f32(&self, addr: usize) -> Option<f32> {
        self.read_arr::<4>(addr).map(f32::from_le_bytes)
    }
    pub fn read_f64(&self, addr: usize) -> Option<f64> {
        self.read_arr::<8>(addr).map(f64::from_le_bytes)
    }
    pub fn read_ptr(&self, addr: usize) -> Option<usize> {
        self.read_u32(addr).map(|v| v as usize)
    }

    /// Reads a .NET string object located at `addr` (length at +4, UTF-16 data at +8).
    pub fn read_dotnet_string(&self, addr: usize) -> Option<String> {
        if addr < 0x10000 {
            return None;
        }
        let len = self.read_u32(addr + 4)? as usize;
        if len == 0 {
            return Some(String::new());
        }
        if len > 2048 {
            return None;
        }
        let mut buf = vec![0u8; len * 2];
        if !self.read(addr + 8, &mut buf) {
            return None;
        }
        let units: Vec<u16> = buf
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        let s = String::from_utf16_lossy(&units);
        Some(s.trim_end_matches('\0').to_string())
    }

    /// Reads a .NET List<int> at `addr`: items pointer at +4, count at +12, raw data at +8.
    pub fn read_i32_list(&self, addr: usize, max: usize) -> Vec<i32> {
        if addr < 0x10000 {
            return Vec::new();
        }
        let Some(count) = self.read_i32(addr + 12) else {
            return Vec::new();
        };
        if count <= 0 || count as usize > max {
            return Vec::new();
        }
        let Some(data) = self.read_ptr(addr + 4) else {
            return Vec::new();
        };
        let count = count as usize;
        let mut buf = vec![0u8; count * 4];
        if !self.read(data + 8, &mut buf) {
            return Vec::new();
        }
        buf.chunks_exact(4)
            .map(|c| i32::from_le_bytes([c[0], c[1], c[2], c[3]]))
            .collect()
    }

    /// Scans all readable memory of the target process for several AOB
    /// signatures (`??` wildcards) in a single pass. Returns the absolute
    /// virtual address of the first match of each signature.
    pub fn scan_many(&self, sigs: &[&str]) -> Vec<Option<usize>> {
        let pats: Vec<Option<Vec<(u8, u8)>>> = sigs.iter().map(|s| parse_sig(s)).collect();
        let mut results: Vec<Option<usize>> = vec![None; sigs.len()];
        let mut remaining = pats.iter().filter(|p| p.is_some()).count();
        if remaining == 0 {
            return results;
        }
        // Patterns in osu! live in JIT-compiled pages (not in the module
        // image), exactly like gosumemory's full address-space map walk.
        let max_len = pats.iter().flatten().map(|p| p.len()).max().unwrap_or(1);
        let overlap = max_len.saturating_sub(1);
        let limit = self.scan_limit();
        let chunk = 4 * 1024 * 1024usize;
        let mut buf = vec![0u8; chunk];
        let mut addr = 0usize;
        while addr < limit && remaining > 0 {
            let mut mbi: MEMORY_BASIC_INFORMATION = unsafe { std::mem::zeroed() };
            let q = unsafe {
                VirtualQueryEx(
                    self.handle,
                    addr as *const c_void,
                    &mut mbi,
                    std::mem::size_of::<MEMORY_BASIC_INFORMATION>(),
                )
            };
            if q == 0 {
                break;
            }
            let region_start = mbi.BaseAddress as usize;
            let region_end = region_start
                .saturating_add(mbi.RegionSize)
                .min(limit);
            let protect = mbi.Protect;
            let readable = mbi.State == MEM_COMMIT
                && (protect & (PAGE_NOACCESS | PAGE_GUARD)) == 0
                && (protect
                    & (PAGE_READONLY
                        | PAGE_READWRITE
                        | PAGE_WRITECOPY
                        | PAGE_EXECUTE_READ
                        | PAGE_EXECUTE_READWRITE
                        | PAGE_EXECUTE_WRITECOPY))
                    != 0;
            if readable && region_end > addr {
                let mut pos = addr.max(region_start);
                while pos < region_end && remaining > 0 {
                    let chunk_end = (pos + chunk).min(region_end);
                    let len = chunk_end - pos;
                    if self.read(pos, &mut buf[..len]) {
                        let hay = &buf[..len];
                        for (i, pat) in pats.iter().enumerate() {
                            if results[i].is_none() {
                                if let Some(pat) = pat {
                                    if let Some(off) = find_pattern(hay, pat) {
                                        results[i] = Some(pos + off);
                                        remaining -= 1;
                                    }
                                }
                            }
                        }
                    }
                    if chunk_end >= region_end {
                        break;
                    }
                    pos = chunk_end.saturating_sub(overlap).max(pos + 1);
                }
            }
            if region_end > addr {
                addr = region_end;
            } else {
                addr = addr.saturating_add(0x1000);
            }
        }
        results
    }

    /// Calls `f(pos, chunk)` over every readable chunk of target memory until it returns true.
    #[allow(dead_code)]
    pub fn scan_all(&self, mut f: impl FnMut(usize, &[u8]) -> bool) {
        let limit = self.scan_limit();
        let chunk = 4 * 1024 * 1024usize;
        let mut buf = vec![0u8; chunk];
        let mut addr = 0usize;
        while addr < limit {
            let mut mbi: MEMORY_BASIC_INFORMATION = unsafe { std::mem::zeroed() };
            let q = unsafe {
                VirtualQueryEx(
                    self.handle,
                    addr as *const c_void,
                    &mut mbi,
                    std::mem::size_of::<MEMORY_BASIC_INFORMATION>(),
                )
            };
            if q == 0 {
                break;
            }
            let region_start = mbi.BaseAddress as usize;
            let region_end = region_start.saturating_add(mbi.RegionSize).min(limit);
            let protect = mbi.Protect;
            let readable = mbi.State == MEM_COMMIT
                && (protect & (PAGE_NOACCESS | PAGE_GUARD)) == 0
                && (protect
                    & (PAGE_READONLY
                        | PAGE_READWRITE
                        | PAGE_WRITECOPY
                        | PAGE_EXECUTE_READ
                        | PAGE_EXECUTE_READWRITE
                        | PAGE_EXECUTE_WRITECOPY))
                    != 0;
            if readable && region_end > addr {
                let mut pos = addr.max(region_start);
                while pos < region_end {
                    let chunk_end = (pos + chunk).min(region_end);
                    let len = chunk_end - pos;
                    if self.read(pos, &mut buf[..len]) {
                        if f(pos, &buf[..len]) {
                            return;
                        }
                    }
                    pos = chunk_end;
                }
            }
            addr = if region_end > addr {
                region_end
            } else {
                addr.saturating_add(0x1000)
            };
        }
    }

    fn scan_limit(&self) -> usize {
        let mut wow: i32 = 0;
        let is_wow = unsafe {
            windows_sys::Win32::System::Threading::IsWow64Process(self.handle, &mut wow) != 0
                && wow != 0
        };
        if is_wow || usize::BITS <= 32 {
            0x8000_0000
        } else {
            0x7fff_ffff_0000
        }
    }
}

fn parse_sig(sig: &str) -> Option<Vec<(u8, u8)>> {
    let mut out = Vec::new();
    for tok in sig.split_whitespace() {
        if tok == "??" || tok == "?" {
            out.push((0u8, 0u8));
        } else {
            let b = u8::from_str_radix(tok, 16).ok()?;
            out.push((b, 0xFF));
        }
    }
    if out.is_empty() {
        None
    } else {
        Some(out)
    }
}

fn find_pattern(hay: &[u8], pat: &[(u8, u8)]) -> Option<usize> {
    if pat.is_empty() || hay.len() < pat.len() {
        return None;
    }
    let (anchor_idx, anchor_val) = pat.iter().enumerate().find(|(_, p)| p.1 != 0)?;
    let anchor_val = anchor_val.0;
    let plen = pat.len();
    let last_anchor_start = hay.len() - plen + anchor_idx;
    let mut i = anchor_idx;
    while i <= last_anchor_start {
        let Some(rel) = hay[i..=last_anchor_start].iter().position(|&b| b == anchor_val) else {
            return None;
        };
        let anchor_pos = i + rel;
        let start = anchor_pos - anchor_idx;
        if pat.iter().enumerate().all(|(k, &(b, m))| m == 0 || hay[start + k] == b) {
            return Some(start);
        }
        i = anchor_pos + 1;
    }
    None
}
