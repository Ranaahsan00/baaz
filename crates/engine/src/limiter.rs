use parking_lot::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

/// Token bucket shared by every connection it limits. Callers may overdraw by
/// one chunk; the debt is paid by whoever asks next, which keeps the average
/// exact without splitting network chunks.
#[derive(Debug)]
pub struct Limiter {
    rate: AtomicU64,
    bucket: Mutex<(f64, Instant)>,
}

impl Default for Limiter {
    fn default() -> Self {
        Self::new(0)
    }
}

impl Limiter {
    /// `rate` in bytes per second; zero means unlimited.
    pub fn new(rate: u64) -> Self {
        Self { rate: AtomicU64::new(rate), bucket: Mutex::new((0.0, Instant::now())) }
    }

    pub fn set_rate(&self, rate: u64) {
        self.rate.store(rate, Ordering::Relaxed);
        *self.bucket.lock() = (0.0, Instant::now());
    }

    pub fn rate(&self) -> u64 {
        self.rate.load(Ordering::Relaxed)
    }

    pub async fn take(&self, bytes: usize) {
        loop {
            let rate = self.rate() as f64;
            if rate <= 0.0 {
                return;
            }
            let wait = {
                let mut b = self.bucket.lock();
                let now = Instant::now();
                // Allow a quarter second of burst so slow limits stay smooth.
                b.0 = (b.0 + now.duration_since(b.1).as_secs_f64() * rate).min(rate * 0.25);
                b.1 = now;
                if b.0 >= 0.0 {
                    b.0 -= bytes as f64;
                    return;
                }
                -b.0 / rate
            };
            // Wake at least twice a second so a changed limit applies promptly.
            tokio::time::sleep(Duration::from_secs_f64(wait.clamp(0.005, 0.5))).await;
        }
    }
}

/// "No more than X MB every Y hours", for connections with a fair-use policy.
#[derive(Debug, Default)]
pub struct Quota {
    state: Mutex<QuotaState>,
}

#[derive(Debug, Default, Clone, Copy)]
struct QuotaState {
    cap: u64,
    window: Duration,
    used: u64,
    since: Option<Instant>,
}

impl Quota {
    pub fn configure(&self, cap_bytes: u64, window: Duration) {
        let mut s = self.state.lock();
        if s.cap != cap_bytes || s.window != window {
            *s = QuotaState { cap: cap_bytes, window, used: 0, since: None };
        }
    }

    /// Seconds until the quota opens again, or `None` while there is room.
    pub fn blocked_for(&self) -> Option<Duration> {
        let mut s = self.state.lock();
        if s.cap == 0 {
            return None;
        }
        if let Some(since) = s.since {
            let passed = since.elapsed();
            if passed >= s.window {
                s.used = 0;
                s.since = None;
            } else if s.used >= s.cap {
                return Some(s.window - passed);
            }
        }
        None
    }

    pub async fn take(&self, bytes: usize) {
        while let Some(wait) = self.blocked_for() {
            tokio::time::sleep(wait.min(Duration::from_secs(2))).await;
        }
        let mut s = self.state.lock();
        if s.cap > 0 {
            s.since.get_or_insert_with(Instant::now);
            s.used += bytes as u64;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn keeps_average_near_the_limit() {
        let l = Limiter::new(1_000_000);
        let t = Instant::now();
        for _ in 0..100 {
            l.take(10_000).await;
        }
        // 1 MB at 1 MB/s; the last chunk's debt and the burst are not waited for.
        let s = t.elapsed().as_secs_f64();
        assert!((0.7..1.4).contains(&s), "took {s}");
    }

    #[tokio::test]
    async fn quota_blocks_until_the_window_ends() {
        let q = Quota::default();
        q.configure(100, Duration::from_millis(300));
        q.take(100).await;
        assert!(q.blocked_for().is_some());
        tokio::time::sleep(Duration::from_millis(320)).await;
        assert!(q.blocked_for().is_none());
    }
}
