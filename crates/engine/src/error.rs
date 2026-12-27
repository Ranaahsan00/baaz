use serde::{Deserialize, Serialize};

/// Machine-readable reason a download stopped. The UI translates these, so the
/// names are part of the public contract.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FaultCode {
    Cancelled,
    InvalidUrl,
    Network,
    Timeout,
    NotFound,
    Forbidden,
    Server,
    RangeLost,
    FileChanged,
    /// A web page came instead of the file: a login or an expired link.
    WebPage,
    /// Too many questions from this connection, or from its neighbours.
    TurnedAway,
    /// The site shows this only to people who are signed in there.
    SignIn,
    DiskFull,
    Disk,
    Checksum,
    MediaUnavailable,
    ToolMissing,
    ToolFailed,
    Unsupported,
    NotFoundLocally,
    Other,
}

#[derive(Clone, Debug, Serialize, Deserialize, thiserror::Error)]
#[error("{message}")]
#[serde(rename_all = "camelCase")]
pub struct Fault {
    pub code: FaultCode,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub http: Option<u16>,
}

pub type Result<T, E = Fault> = std::result::Result<T, E>;

impl Fault {
    pub fn new(code: FaultCode, message: impl Into<String>) -> Self {
        Self { code, message: message.into(), http: None }
    }

    pub fn cancelled() -> Self {
        Self::new(FaultCode::Cancelled, "Stopped")
    }

    pub fn other(message: impl Into<String>) -> Self {
        Self::new(FaultCode::Other, message)
    }

    pub fn status(status: u16) -> Self {
        let (code, message) = match status {
            401 | 407 => (FaultCode::Forbidden, "The server asked for a login"),
            403 => (FaultCode::Forbidden, "The server refused this link"),
            404 | 410 => (FaultCode::NotFound, "The file is no longer at this link"),
            408 | 429 => (FaultCode::Server, "The server is limiting requests"),
            500..=599 => (FaultCode::Server, "The server had a problem"),
            _ => (FaultCode::Server, "The server sent an unexpected answer"),
        };
        Self { code, message: format!("{message} (HTTP {status})"), http: Some(status) }
    }

    /// Worth waiting and trying again without the user doing anything.
    pub fn is_transient(&self) -> bool {
        match self.code {
            FaultCode::Network | FaultCode::Timeout => true,
            FaultCode::Server => self.http.is_none_or(|s| s == 408 || s == 429 || s >= 500),
            _ => false,
        }
    }
}

impl From<reqwest::Error> for Fault {
    fn from(e: reqwest::Error) -> Self {
        if e.is_builder() {
            return Fault::new(FaultCode::InvalidUrl, "This link is not valid");
        }
        if e.is_timeout() {
            return Fault::new(FaultCode::Timeout, "The server stopped responding");
        }
        // The top-level message only says "error sending request"; the cause
        // (DNS, refused, TLS) is what helps, so walk to the innermost source.
        let mut cause: &dyn std::error::Error = &e;
        while let Some(next) = cause.source() {
            cause = next;
        }
        Fault::new(FaultCode::Network, format!("Connection problem: {cause}"))
    }
}

impl From<std::io::Error> for Fault {
    fn from(e: std::io::Error) -> Self {
        use std::io::ErrorKind::*;
        match e.kind() {
            StorageFull | QuotaExceeded => Fault::new(FaultCode::DiskFull, "The disk is full"),
            PermissionDenied => {
                Fault::new(FaultCode::Disk, "No permission to write in this folder")
            }
            NotFound => Fault::new(FaultCode::Disk, "The folder or file is missing"),
            _ => Fault::new(FaultCode::Disk, format!("Disk problem: {e}")),
        }
    }
}
