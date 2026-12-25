#!/usr/bin/env python3
"""
Video Upscaler (desktop) — companion to the in-browser /tools/video-upscaler.

Uses FFmpeg (lanczos scaling + light denoise + unsharp) and, if it is
installed, realesrgan-ncnn-vulkan for AI upscaling frame by frame.

Usage:
  python video_upscale.py input.mp4                 # 4K (2160p), FFmpeg
  python video_upscale.py input.mp4 --height 1080   # Full HD
  python video_upscale.py input.mp4 --ai            # Real-ESRGAN (needs realesrgan-ncnn-vulkan on PATH)
  python video_upscale.py folder/ --height 1440     # every video in a folder

Requires: FFmpeg on PATH (https://ffmpeg.org). Optional: realesrgan-ncnn-vulkan.
"""
import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=width,height,r_frame_rate", "-of", "json", str(path)],
        capture_output=True, text=True, check=True).stdout
    s = json.loads(out)["streams"][0]
    num, den = s["r_frame_rate"].split("/")
    return int(s["width"]), int(s["height"]), float(num) / float(den or 1)


def ffmpeg_upscale(src, dst, height, crf, sharpen):
    vf = (f"hqdn3d=1.5:1.5:6:6,scale=-2:{height}:flags=lanczos,"
          f"unsharp=5:5:{sharpen}:5:5:0.0")
    cmd = ["ffmpeg", "-y", "-i", str(src), "-vf", vf, "-c:v", "libx264", "-preset", "slow",
           "-crf", str(crf), "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k",
           "-movflags", "+faststart", str(dst)]
    subprocess.run(cmd, check=True)


def ai_upscale(src, dst, height, crf, model):
    exe = shutil.which("realesrgan-ncnn-vulkan")
    if not exe:
        sys.exit("realesrgan-ncnn-vulkan was not found on PATH — run without --ai, or install it.")
    _, _, fps = probe(src)
    with tempfile.TemporaryDirectory() as tmp:
        frames, up = Path(tmp, "in"), Path(tmp, "out")
        frames.mkdir(); up.mkdir()
        subprocess.run(["ffmpeg", "-y", "-i", str(src), str(frames / "%08d.png")], check=True)
        subprocess.run([exe, "-i", str(frames), "-o", str(up), "-n", model, "-s", "4", "-f", "png"], check=True)
        subprocess.run(["ffmpeg", "-y", "-framerate", f"{fps:.6f}", "-i", str(up / "%08d.png"), "-i", str(src),
                        "-map", "0:v", "-map", "1:a?", "-vf", f"scale=-2:{height}:flags=lanczos",
                        "-c:v", "libx264", "-preset", "slow", "-crf", str(crf), "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(dst)], check=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="video file or folder")
    ap.add_argument("--height", type=int, default=2160, help="output height (1080, 1440, 2160…)")
    ap.add_argument("--crf", type=int, default=16, help="quality, lower = better (default 16)")
    ap.add_argument("--sharpen", type=float, default=0.8, help="unsharp amount for FFmpeg mode")
    ap.add_argument("--ai", action="store_true", help="use Real-ESRGAN (realesrgan-ncnn-vulkan)")
    ap.add_argument("--model", default="realesr-animevideov3", help="Real-ESRGAN model name")
    a = ap.parse_args()
    if not shutil.which("ffmpeg"):
        sys.exit("FFmpeg was not found on PATH. Install it from https://ffmpeg.org first.")
    src = Path(a.input)
    files = sorted(p for p in src.iterdir() if p.suffix.lower() in VIDEO_EXT) if src.is_dir() else [src]
    for f in files:
        out = f.with_name(f"{f.stem}_{a.height}p.mp4")
        print(f"→ {f.name}  →  {out.name}")
        (ai_upscale(f, out, a.height, a.crf, a.model) if a.ai else ffmpeg_upscale(f, out, a.height, a.crf, a.sharpen))
    print("Done.")


if __name__ == "__main__":
    main()
