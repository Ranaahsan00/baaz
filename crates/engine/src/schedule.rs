use crate::model::Schedule;
use chrono::{Datelike, Local, NaiveDateTime, Timelike};

fn minutes(hhmm: &str) -> Option<u32> {
    let (h, m) = hhmm.trim().split_once(':')?;
    let (h, m): (u32, u32) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

/// Whether a queue should be running at this moment. Windows may cross
/// midnight; the chosen days are the days on which they begin.
pub fn is_open(s: &Schedule, now: NaiveDateTime) -> bool {
    if !s.on {
        return false;
    }
    let Some(start) = minutes(&s.start) else { return false };
    let t = now.hour() * 60 + now.minute();
    let today = now.weekday().num_days_from_monday() as usize;
    let yesterday = (today + 6) % 7;
    match minutes(&s.stop) {
        // No end: open for one minute, which is enough to start the queue.
        None => s.days[today] && t == start,
        Some(stop) if stop > start => s.days[today] && (start..stop).contains(&t),
        Some(stop) => (s.days[today] && t >= start) || (s.days[yesterday] && t < stop),
    }
}

pub fn is_open_now(s: &Schedule) -> bool {
    is_open(s, Local::now().naive_local())
}

/// What to do when the window opens or closes: start or stop the queue, if
/// anything, and whether "only once" is now used up.
pub fn turn(s: &Schedule, was: bool, open: bool) -> (Option<bool>, bool) {
    let endless = s.stop.is_empty();
    if was == open {
        return (None, false);
    }
    // Without an end nothing happens at the close, so the opening counts.
    ((open || !endless).then_some(open), s.once && open == endless)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    fn at(day: u32, h: u32, m: u32) -> NaiveDateTime {
        // 2026-12-21 is a Monday.
        NaiveDate::from_ymd_opt(2026, 12, day).unwrap().and_hms_opt(h, m, 0).unwrap()
    }

    #[test]
    fn handles_windows_that_cross_midnight() {
        let mut s = Schedule { on: true, start: "23:00".into(), stop: "06:00".into(), days: [false; 7], once: false };
        s.days[0] = true; // Monday night only
        assert!(!is_open(&s, at(21, 22, 59)));
        assert!(is_open(&s, at(21, 23, 0)));
        assert!(is_open(&s, at(22, 5, 59)));
        assert!(!is_open(&s, at(22, 6, 0)));
        assert!(!is_open(&s, at(22, 23, 30)));
        assert!(!is_open(&s, at(21, 5, 0)));
    }

    #[test]
    fn opens_closes_and_uses_up_a_single_run() {
        let mut s = Schedule { on: true, start: "01:00".into(), stop: "06:00".into(), days: [true; 7], once: false };
        assert_eq!((turn(&s, false, true), turn(&s, true, true), turn(&s, true, false)), ((Some(true), false), (None, false), (Some(false), false)));
        s.once = true;
        assert_eq!((turn(&s, false, true), turn(&s, true, false)), ((Some(true), false), (Some(false), true)));
        s.stop.clear();
        assert_eq!((turn(&s, false, true), turn(&s, true, false)), ((Some(true), true), (None, false)));
    }

    #[test]
    fn handles_plain_windows_and_bad_input() {
        let mut s = Schedule { on: true, start: "09:00".into(), stop: "17:00".into(), days: [true; 7], once: false };
        assert!(is_open(&s, at(21, 9, 0)) && !is_open(&s, at(21, 17, 0)));
        s.stop.clear();
        assert!(is_open(&s, at(21, 9, 0)) && !is_open(&s, at(21, 9, 1)));
        s.start = "25:99".into();
        assert!(!is_open(&s, at(21, 9, 0)));
        s.on = false;
        assert!(!is_open(&s, at(21, 9, 0)));
    }
}
