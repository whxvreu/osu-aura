//! Persistent per-map analyzer sessions.
//!
//! Every finished live map (or reset attempt) is archived here with its
//! per-note records so the user can browse maps separately and the tablet
//! advice can aggregate all analysed cursor movement.

use crate::model::{Analyzer, AnalyzerNote};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

pub const MAX_SESSIONS: usize = 16;
pub const MAX_NOTES_PER_SESSION: usize = 4000;
/// Sessions with fewer notes are noise and are not archived.
pub const MIN_NOTES_TO_ARCHIVE: usize = 10;

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct SessionRecord {
    pub id: u64,
    pub saved_at: u64,
    pub summary: Analyzer,
    pub notes: Vec<AnalyzerNote>,
}

#[derive(Clone, Serialize, Deserialize, Default, Debug)]
#[serde(default, rename_all = "camelCase")]
pub struct HistoryEntry {
    pub id: u64,
    pub saved_at: u64,
    pub summary: Analyzer,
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
            // Legacy files had no version field. Keep them readable but mark
            // them with the old schema version so new reports are not silently
            // treated as produced by the current metric definitions.
            h.version = if h.sessions.is_empty() {
                crate::model::ANALYZER_METRIC_VERSION
            } else {
                1
            };
        }
        if h.next_id == 0 {
            h.next_id = h.sessions.iter().map(|s| s.id).max().unwrap_or(0) + 1;
        }
        h
    }

    pub fn save(&self, path: &Path) {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(bytes) = serde_json::to_vec(self) {
            let _ = fs::write(path, bytes);
        }
    }

    /// Adds a session, keeps the newest `MAX_SESSIONS` ones and returns its id.
    pub fn push(&mut self, mut summary: Analyzer, mut notes: Vec<AnalyzerNote>) -> u64 {
        self.version = crate::model::ANALYZER_METRIC_VERSION;
        let id = self.next_id.max(1);
        self.next_id = id + 1;
        if notes.len() > MAX_NOTES_PER_SESSION {
            let drop = notes.len() - MAX_NOTES_PER_SESSION;
            notes.drain(0..drop);
        }
        summary.active = false;
        self.sessions.push(SessionRecord {
            id,
            saved_at: unix_now(),
            summary,
            notes,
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
        // Old format without a version field.
        fs::write(
            &path,
            r#"{"nextId":2,"sessions":[{"id":1,"savedAt":1,"summary":{"notes":3},"notes":[]}]}"#,
        )
        .unwrap();
        let mut h = AnalyzerHistory::load(&path);
        assert_eq!(h.version, 1);
        assert_eq!(h.next_id, 2);
        assert_eq!(h.sessions.len(), 1);

        let id = h.push(Analyzer::default(), Vec::new());
        assert_eq!(id, 2);
        assert_eq!(h.version, crate::model::ANALYZER_METRIC_VERSION);
        h.save(&path);
        let reloaded = AnalyzerHistory::load(&path);
        assert_eq!(reloaded.version, crate::model::ANALYZER_METRIC_VERSION);
        assert_eq!(reloaded.sessions.len(), 2);
    }
}
