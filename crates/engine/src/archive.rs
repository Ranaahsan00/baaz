//! Lists what is inside a ZIP on a server by reading only its index, which
//! sits at the end of the file.

use crate::error::{Fault, FaultCode, Result};
use crate::net::{self, Target};
use reqwest::{Client, StatusCode};
use serde::Serialize;
use std::time::Duration;

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Entry {
    pub name: String,
    pub size: u64,
    pub folder: bool,
}

const MAX_INDEX: u64 = 32 * 1024 * 1024;

pub async fn list(client: &Client, target: &Target, total: u64) -> Result<Vec<Entry>> {
    let tail_at = total.saturating_sub(66_000);
    let tail = fetch(client, target, tail_at, total).await?;
    let (mut at, mut len) = locate(&tail).ok_or_else(not_zip)?;
    if at == u32::MAX as u64 || len == u32::MAX as u64 {
        // ZIP64: a second, larger record holds the real numbers.
        let loc = rfind(&tail, b"PK\x06\x07").ok_or_else(not_zip)?;
        let rec_at = u64_at(&tail, loc + 8).ok_or_else(not_zip)?;
        let rec = fetch(client, target, rec_at, (rec_at + 56).min(total)).await?;
        len = u64_at(&rec, 40).ok_or_else(not_zip)?;
        at = u64_at(&rec, 48).ok_or_else(not_zip)?;
    }
    if len > MAX_INDEX || at.checked_add(len).is_none_or(|e| e > total) {
        return Err(not_zip());
    }
    let index = if at >= tail_at {
        tail[(at - tail_at) as usize..(at - tail_at + len) as usize].to_vec()
    } else {
        fetch(client, target, at, at + len).await?
    };
    Ok(parse(&index))
}

fn not_zip() -> Fault {
    Fault::new(FaultCode::Unsupported, "This file does not look like a ZIP archive")
}

async fn fetch(client: &Client, target: &Target, from: u64, to: u64) -> Result<Vec<u8>> {
    if to <= from {
        return Err(not_zip());
    }
    let r = net::get(client, target, Some((from, Some(to))), Duration::from_secs(30)).await?;
    if r.status() != StatusCode::PARTIAL_CONTENT {
        return Err(Fault::new(FaultCode::Unsupported, "This server does not allow looking inside the file"));
    }
    Ok(r.bytes().await?.to_vec())
}

fn rfind(data: &[u8], sig: &[u8]) -> Option<usize> {
    data.windows(sig.len()).rposition(|w| w == sig)
}

fn u16_at(d: &[u8], i: usize) -> Option<u64> {
    Some(u16::from_le_bytes(d.get(i..i + 2)?.try_into().ok()?) as u64)
}
fn u32_at(d: &[u8], i: usize) -> Option<u64> {
    Some(u32::from_le_bytes(d.get(i..i + 4)?.try_into().ok()?) as u64)
}
fn u64_at(d: &[u8], i: usize) -> Option<u64> {
    Some(u64::from_le_bytes(d.get(i..i + 8)?.try_into().ok()?))
}

/// `(offset, length)` of the index from the end-of-archive record.
fn locate(tail: &[u8]) -> Option<(u64, u64)> {
    let i = rfind(tail, b"PK\x05\x06")?;
    Some((u32_at(tail, i + 16)?, u32_at(tail, i + 12)?))
}

fn parse(index: &[u8]) -> Vec<Entry> {
    let (mut out, mut i) = (vec![], 0);
    while index.get(i..i + 4) == Some(b"PK\x01\x02") {
        let read = || {
            let (n, extra, comment) = (u16_at(index, i + 28)?, u16_at(index, i + 30)?, u16_at(index, i + 32)?);
            let name = index.get(i + 46..i + 46 + n as usize)?;
            let mut size = u32_at(index, i + 24)?;
            if size == u32::MAX as u64 {
                // The first ZIP64 field is the unpacked size.
                let e = i + 46 + n as usize;
                if u16_at(index, e)? == 1 {
                    size = u64_at(index, e + 4)?;
                }
            }
            Some((String::from_utf8_lossy(name).into_owned(), size, 46 + n + extra + comment))
        };
        let Some((name, size, step)) = read() else { break };
        out.push(Entry { folder: name.ends_with('/'), name, size });
        i += step as usize;
        if out.len() >= 20_000 {
            break;
        }
    }
    out
}
