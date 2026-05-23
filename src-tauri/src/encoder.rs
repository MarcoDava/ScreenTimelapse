use anyhow::{anyhow, Result};
use std::path::{Path, PathBuf};
use std::time::Duration;
use tokio::io::AsyncWriteExt;
use tokio::process::{Child, ChildStdin, Command};

pub fn ffmpeg_exe() -> &'static str {
    "ffmpeg"
}

pub async fn detect_encoder() -> String {
    let out = Command::new(ffmpeg_exe())
        .args(["-hide_banner", "-encoders"])
        .output()
        .await;
    let Ok(out) = out else { return "libx264".to_string() };
    let text = String::from_utf8_lossy(&out.stdout).to_string()
        + &String::from_utf8_lossy(&out.stderr);

    for encoder in ["h264_nvenc", "h264_qsv", "h264_amf"] {
        if text.contains(encoder) {
            return encoder.to_string();
        }
    }
    "libx264".to_string()
}

fn encoder_args(encoder: &str) -> Vec<String> {
    match encoder {
        "h264_nvenc" => vec![
            "-c:v".into(), "h264_nvenc".into(),
            "-preset".into(), "p4".into(),
            "-rc".into(), "vbr".into(),
            "-cq".into(), "24".into(),
        ],
        "h264_qsv" => vec![
            "-c:v".into(), "h264_qsv".into(),
            "-global_quality".into(), "24".into(),
        ],
        "h264_amf" => vec![
            "-c:v".into(), "h264_amf".into(),
            "-quality".into(), "balanced".into(),
        ],
        _ => vec![
            "-c:v".into(), "libx264".into(),
            "-preset".into(), "veryfast".into(),
            "-crf".into(), "23".into(),
        ],
    }
}

pub struct FfmpegProcess {
    child: Child,
    stdin: ChildStdin,
    pub output_path: PathBuf,
}

impl FfmpegProcess {
    pub async fn spawn_rawvideo(
        pix_fmt: &str,
        width: u32,
        height: u32,
        encoder: &str,
        output: &Path,
    ) -> Result<Self> {
        if let Some(parent) = output.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }

        let size_arg = format!("{}x{}", width, height);
        let enc_args = encoder_args(encoder);

        let mut cmd = Command::new(ffmpeg_exe());
        cmd.args([
            "-y",
            "-f", "rawvideo",
            "-pix_fmt", pix_fmt,
            "-s", &size_arg,
            "-r", "30",
            "-i", "pipe:0",
        ]);
        cmd.args(enc_args.iter().map(String::as_str));
        cmd.args([
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            output.to_str().ok_or_else(|| anyhow!("bad path"))?,
        ]);
        cmd.stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());

        let mut child = cmd.spawn()?;
        let stdin = child.stdin.take().ok_or_else(|| anyhow!("no stdin"))?;
        Ok(Self { child, stdin, output_path: output.to_owned() })
    }

    pub async fn write_frame(&mut self, data: &[u8]) -> Result<()> {
        self.stdin.write_all(data).await?;
        self.stdin.flush().await?;
        Ok(())
    }

    pub async fn finish(mut self) -> Result<PathBuf> {
        drop(self.stdin);
        self.child.wait().await?;
        Ok(self.output_path)
    }
}

pub struct WebcamFfmpeg {
    child: Child,
    stdin: ChildStdin,
    pub output_path: PathBuf,
}

impl WebcamFfmpeg {
    pub async fn spawn_dshow(
        device_name: &str,
        period_secs: u64,
        encoder: &str,
        output: &Path,
    ) -> Result<Self> {
        if let Some(parent) = output.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }

        let fps = 30u64;
        let skip = fps * period_secs;
        let select_expr = format!("not(mod(n\\,{}))", skip);
        let vf = format!("select='{}',setpts=N/FRAME_RATE/TB", select_expr);
        let enc_args = encoder_args(encoder);

        let mut cmd = Command::new(ffmpeg_exe());
        cmd.args([
            "-y",
            "-f", "dshow",
            "-framerate", &fps.to_string(),
            "-i", &format!("video={}", device_name),
            "-vf", &vf,
            "-r", "30",
        ]);
        cmd.args(enc_args.iter().map(String::as_str));
        cmd.args([
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            output.to_str().ok_or_else(|| anyhow!("bad path"))?,
        ]);
        cmd.stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());

        let mut child = cmd.spawn()?;
        let stdin = child.stdin.take().ok_or_else(|| anyhow!("no stdin"))?;
        Ok(Self { child, stdin, output_path: output.to_owned() })
    }

    pub async fn stop(mut self) -> Result<PathBuf> {
        // Send 'q' to let ffmpeg finalize the MP4 before exiting
        self.stdin.write_all(b"q\n").await.ok();
        drop(self.stdin);
        // Wait up to 15s for graceful exit, then force kill
        if tokio::time::timeout(Duration::from_secs(15), self.child.wait())
            .await
            .is_err()
        {
            self.child.kill().await.ok();
            self.child.wait().await.ok();
        }
        Ok(self.output_path)
    }
}

pub async fn list_dshow_devices() -> Vec<String> {
    let out = Command::new(ffmpeg_exe())
        .args(["-f", "dshow", "-list_devices", "true", "-i", "dummy"])
        .output()
        .await;
    let Ok(out) = out else { return vec![] };
    let text = String::from_utf8_lossy(&out.stderr).to_string();

    let mut devices = Vec::new();
    let mut in_video = false;
    for line in text.lines() {
        if line.contains("DirectShow video devices") {
            in_video = true;
        } else if line.contains("DirectShow audio devices") {
            in_video = false;
        }
        if in_video {
            if let Some(start) = line.find('"') {
                if let Some(end) = line[start + 1..].find('"') {
                    let name = &line[start + 1..start + 1 + end];
                    if !name.is_empty() {
                        devices.push(name.to_string());
                    }
                }
            }
        }
    }
    devices
}
