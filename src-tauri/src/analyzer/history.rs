//! Persistent per-map analyzer sessions.
//!
//! Every finished live map (or reset attempt) is archived here with its
//! per-note records, raw capture metadata and environment metadata so the user
//! can browse maps separately and old archives can be migrated/recomputed.
//!
//! Schema history:
//! - v1 (legacy, no `version` field): `{nextId, sessions:[{id,savedAt,summary,notes}]}`.
//! - v2: session records carry `schemaVersion`, `notesTotal`, `notesTruncated`,
//!   `raw` (map/mods/clock/raw hit errors/environment), and `history.version`
//!   tracks the schema version. `summary.metricVersion` tracks metric
//!   definitions separately; untruncated v1 sessions are recomputed with the
//!   current metric definitions on load.

use crate::model::{Analyzer, AnalyzerNote, ANALYZER_METRIC_VERSION};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub const HISTORY_SCHEMA_VERSION: u32 = 2;
pub const MAX_SESSIONS: usize = 16;
pub const MAX_NOTES_PER_SESSION: usize = 4000;
pub const MAX_RAW_HIT_ERRORS: usize = 50_000;
/// Sessions with fewer notes are noise and are not archived.
pub const MIN_NOTES_TO_ARCHIVE: usize = 10;

/// Raw capture metadata stored alongside a session. These are observations /
/// environment fields (not derived metrics); `hit_errors` is the raw memory
/// list observed at archive time (capped at `MAX_RAW_HIT_ERRORS`).
#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct SessionRaw {
    pub map_md5: String,
    pub map_folder: String,
    pub osu_file: String,
    pub map_title: String,
    pub mods: u32,
    pub clock_source: String,
    pub notes_source: String,
    pub first_clock_ms: i32,
    pub last_clock_ms: i32,
    pub retries: i32,
    pub hit_errors: Vec<i32>,
    pub od_effective: f32,
    pub cs_effective: f32,
    pub speed: f64,
    pub win300: f32,
    pub win100: f32,
    pub win50: f32,
    pub format_version: u32,
    pub score_v2: bool,
    pub object_count_total: u32,
    pub circle_count: u32,
    pub slider_count: u32,
    pub spinner_count: u32,
    pub app_version: String,
    pub os: String,
    pub arch: String,
}

impl SessionRaw {
    pub fn current_env() -> Self {
        SessionRaw {
            app_version: env!("CARGO_PKG_VERSION").to_string(),
            os: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            ..Default::default()
        }
    }

    pub fn capped_hit_errors(&self) -> Vec<i32> {
        if self.hit_errors.len() > MAX_RAW_HIT_ERRORS {
            self.hit_errors[self.hit_errors.len() - MAX_RAW_HIT_ERRORS..].to_vec()
        } else {
            self.hit_errors.clone()
        }
    }
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct SessionRecord {
    pub schema_version: u32,
    pub id: u64,
    pub saved_at: u64,
    pub summary: Analyzer,
    pub notes: Vec<AnalyzerNote>,
    /// Full note count of the original session (>= `notes.len()`).
    pub notes_total: usize,
    /// True when `notes` was truncated to `MAX_NOTES_PER_SESSION`.
    pub notes_truncated: bool,
    pub raw: SessionRaw,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: u64,
    pub saved_at: u64,
    pub summary: Analyzer,
    pub notes_total: usize,
    pub notes_truncated: bool,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct AnalyzerHistory {
    /// Schema/history version; old files without it are treated as legacy (1).
    pub version: u32,
    pub next_id: u64,
    pub sessions: Vec<SessionRecord>,
}

pub fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

impl AnalyzerHistory {
    pub fn load(path: &Path) -> Self {
        let mut h: AnalyzerHistory = fs::read(path)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        if h.version == 0 {
            // Legacy files had no version field.
            h.version = if h.sessions.is_empty() { HISTORY_SCHEMA_VERSION } else { 1 };
        }
        if h.next_id == 0 {
            h.next_id = h.sessions.iter().map(|s| s.id).max().unwrap_or(0) + 1;
        }
        h.migrate();
        h
    }

    /// Brings loaded records to the current schema: fills v2 fields and
    /// recomputes untruncated legacy summaries with the current metric
    /// definitions. Truncated legacy sessions are not recomputed (their counts
    /// cannot be reproduced) and keep their old `metricVersion`.
    pub fn migrate(&mut self) {
        for rec in &mut self.sessions {
            if rec.notes_total == 0 {
                rec.notes_total = rec.notes.len().max(rec.summary.notes as usize);
            }
            rec.notes_truncated = rec.notes_total > rec.notes.len();
            if !rec.notes_truncated && rec.summary.metric_version != ANALYZER_METRIC_VERSION {
                super::stats::recompute_core(&mut rec.summary, &rec.notes);
            }
            if rec.schema_version < HISTORY_SCHEMA_VERSION {
                rec.schema_version = HISTORY_SCHEMA_VERSION;
            }
        }
        if !self.sessions.is_empty() && self.version < HISTORY_SCHEMA_VERSION {
            self.version = HISTORY_SCHEMA_VERSION;
        } else if self.sessions.is_empty() {
            self.version = HISTORY_SCHEMA_VERSION;
        }
    }

    pub fn save(&self, path: &Path) {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(bytes) = serde_json::to_vec(self) {
            // Atomic replace: write a sibling temp file then rename. Falls back
            // to a direct write if the platform refuses the rename.
            let tmp = path.with_extension("json.tmp");
            if fs::write(&tmp, &bytes).is_ok() && fs::rename(&tmp, path).is_ok() {
                return;
            }
            let _ = fs::remove_file(&tmp);
            let _ = fs::write(path, bytes);
        }
    }

    /// Adds a session, records raw metadata, truncates notes if needed (keeping
    /// the full summary counters and `notes_total`), keeps the newest
    /// `MAX_SESSIONS` sessions and returns the new id.
    pub fn push(&mut self, mut summary: Analyzer, mut notes: Vec<AnalyzerNote>, raw: SessionRaw) -> u64 {
        self.version = HISTORY_SCHEMA_VERSION;
        let id = self.next_id.max(1);
        self.next_id = id + 1;
        let notes_total = notes.len().max(summary.notes as usize);
        if notes.len() > MAX_NOTES_PER_SESSION {
            let drop = notes.len() - MAX_NOTES_PER_SESSION;
            notes.drain(0..drop);
        }
        let notes_truncated = notes_total > notes.len();
        summary.active = false;
        let mut raw = raw;
        raw.hit_errors = raw.capped_hit_errors();
        self.sessions.push(SessionRecord {
            schema_version: HISTORY_SCHEMA_VERSION,
            id,
            saved_at: unix_now(),
            summary,
            notes,
            notes_total,
            notes_truncated,
            raw,
        });
        while self.sessions.len() > MAX_SESSIONS {
            self.sessions.remove(0);
        }
        id
    }

    /// Newest first.
    pub fn entries(&self) -> Vec<HistoryEntry> {
        self.sessions
            .iter()
            .rev()
            .map(|r| HistoryEntry {
                id: r.id,
                saved_at: r.saved_at,
                summary: r.summary.clone(),
                notes_total: r.notes_total,
                notes_truncated: r.notes_truncated,
            })
            .collect()
    }

    pub fn get(&self, id: u64) -> Option<&SessionRecord> {
        self.sessions.iter().find(|s| s.id == id)
    }

    #[allow(dead_code)]
    pub fn clear(&mut self) {
        self.sessions.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn legacy_history_files_get_schema_version() {
        let dir = std::env::temp_dir().join(format!("aura_hist_test_{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("h.json");
        // Old format without a version field; summary was produced by old
        // metrics (metricVersion 0) and has one 300 hit note.
        fs::write(
            &path,
            r#"{"nextId":2,"sessions":[{"id":1,"savedAt":1,"summary":{"notes":1,"hits":1,"metricVersion":0},"notes":[{"verdict":"300","timingMs":10.0,"aimR":0.2}]}]}"#,
        )
        .unwrap();
        let mut h = AnalyzerHistory::load(&path);
        assert_eq!(h.version, HISTORY_SCHEMA_VERSION);
        assert_eq!(h.next_id, 2);
        assert_eq!(h.sessions.len(), 1);
        let rec = &h.sessions[0];
        assert_eq!(rec.schema_version, HISTORY_SCHEMA_VERSION);
        assert_eq!(rec.notes_total, 1);
        assert!(!rec.notes_truncated);
        // Untruncated legacy session was recomputed with current metrics.
        assert_eq!(rec.summary.metric_version, ANALYZER_METRIC_VERSION);
        assert_eq!(rec.summary.stats_status, "insufficient_data");
        assert_eq!(rec.summary.quality.label, ""); // metadata preserved

        let id = h.push(
            Analyzer::default(),
            Vec::new(),
            SessionRaw::current_env(),
        );
        assert_eq!(id, 2);
        h.save(&path);
        let reloaded = AnalyzerHistory::load(&path);
        assert_eq!(reloaded.version, HISTORY_SCHEMA_VERSION);
        assert_eq!(reloaded.sessions.len(), 2);
        assert!(!reloaded.sessions[1].raw.app_version.is_empty());
    }

    #[test]
    fn truncation_preserves_full_summary_and_marks_flags() {
        let mut h = AnalyzerHistory::default();
        let notes: Vec<AnalyzerNote> = (0..(MAX_NOTES_PER_SESSION + 25))
            .map(|i| AnalyzerNote {
                verdict: "300".into(),
                timing_ms: Some((i % 5) as f32),
                ..Default::default()
            })
            .collect();
        let mut summary = Analyzer::default();
        summary.notes = notes.len() as u32;
        summary.hits = notes.len() as u32;
        let mut raw = SessionRaw::current_env();
        raw.hit_errors = vec![1; MAX_RAW_HIT_ERRORS + 10];
        let id = h.push(summary, notes, raw);
        let rec = h.get(id).unwrap();
        assert_eq!(rec.notes.len(), MAX_NOTES_PER_SESSION);
        assert_eq!(rec.notes_total, MAX_NOTES_PER_SESSION + 25);
        assert!(rec.notes_truncated);
        assert_eq!(rec.summary.notes as usize, MAX_NOTES_PER_SESSION + 25);
        assert_eq!(rec.raw.hit_errors.len(), MAX_RAW_HIT_ERRORS);
        let e = &h.entries()[0];
        assert!(e.notes_truncated);
        assert_eq!(e.notes_total, MAX_NOTES_PER_SESSION + 25);
    }

    #[test]
    fn legacy_truncated_session_keeps_old_metric_version() {
        let dir = std::env::temp_dir().join(format!("aura_hist_trunc_{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("h.json");
        // summary says 5000 notes, only 2 stored -> truncated legacy record.
        fs::write(
            &path,
            r#"{"nextId":2,"sessions":[{"id":1,"savedAt":1,"summary":{"notes":5000,"metricVersion":1},"notes":[{"verdict":"300","timingMs":1.0},{"verdict":"miss"}]}]}"#,
        )
        .unwrap();
        let h = AnalyzerHistory::load(&path);
        let rec = &h.sessions[0];
        assert!(rec.notes_truncated);
        assert_eq!(rec.notes_total, 5000);
        assert_eq!(rec.summary.metric_version, 1);
    }
}
