use chrono::{Duration, Local, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const KEEP_DAYS: i64 = 400;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Day {
    pub bytes: u64,
    pub files: u64,
}

/// Bytes and finished files per local day, for the dashboard.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Stats {
    pub days: BTreeMap<NaiveDate, Day>,
    pub total_bytes: u64,
    pub total_files: u64,
    pub top_speed: u64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsView {
    /// Oldest first, one entry per day with no gaps.
    pub days: Vec<DayView>,
    pub total_bytes: u64,
    pub total_files: u64,
    pub top_speed: u64,
}

#[derive(Clone, Debug, Serialize)]
pub struct DayView {
    pub date: String,
    pub bytes: u64,
    pub files: u64,
}

impl Stats {
    pub fn add(&mut self, bytes: u64, files: u64) {
        if bytes == 0 && files == 0 {
            return;
        }
        let today = Local::now().date_naive();
        let d = self.days.entry(today).or_default();
        d.bytes += bytes;
        d.files += files;
        self.total_bytes += bytes;
        self.total_files += files;
        let oldest = today - Duration::days(KEEP_DAYS);
        self.days.retain(|d, _| *d >= oldest);
    }

    pub fn view(&self, days: i64) -> StatsView {
        let today = Local::now().date_naive();
        let days = (0..days)
            .rev()
            .map(|back| {
                let date = today - Duration::days(back);
                let d = self.days.get(&date).copied().unwrap_or_default();
                DayView { date: date.to_string(), bytes: d.bytes, files: d.files }
            })
            .collect();
        StatsView { days, total_bytes: self.total_bytes, total_files: self.total_files, top_speed: self.top_speed }
    }
}
