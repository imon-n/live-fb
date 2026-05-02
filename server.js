const express = require("express");
const { spawn } = require("child_process");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

let ffmpegProcess = null;

app.post("/api/go-live", (req, res) => {
  const { streamKey } = req.body;

  if (!streamKey) return res.status(400).json({ error: "Missing stream key" });
  if (ffmpegProcess) return res.status(400).json({ error: "Stream already running" });

  const inputUrl = "http://10.244.169.214:8080/video";

  ffmpegProcess = spawn("ffmpeg", [
    "-i", inputUrl,
    "-f", "lavfi", 
    "-i", "anullsrc=channel_layout=stereo:sample_rate=44100", // Add silent audio
    "-vcodec", "libx264",
    "-preset", "veryfast",
    "-tune", "zerolatency",
    "-pix_fmt", "yuv420p",
    "-r", "30",
    "-g", "60",
    "-b:v", "2000k",
    "-acodec", "aac",
    "-b:a", "128k",
    "-ar", "44100",
    "-shortest",
    "-f", "flv",
    `rtmps://live-api-s.facebook.com:443/rtmp/${streamKey}`,
  ]);

ffmpegProcess.stderr.on("data", (data) => {
  const output = data.toString();
  console.error(`FFmpeg: ${output}`);
  
  // Look for these key indicators:
  if (output.includes("Connection refused")) {
    console.error("Cannot connect to Facebook");
  }
  if (output.includes("Invalid stream key")) {
    console.error("Invalid stream key");
  }
  if (output.includes("frame=")) {
    console.log("Frames are being sent");
  }
});

ffmpegProcess.stdout.on("data", (data) => {
  console.log(`FFmpeg stdout: ${data}`);
});

  ffmpegProcess.on("error", (err) => {
    console.error("Failed to start FFmpeg:", err);
    ffmpegProcess = null;
    res.status(500).json({ error: "Failed to start stream" });
  });

  ffmpegProcess.on("close", (code) => {
    console.log(`FFmpeg exited with code ${code}`);
    ffmpegProcess = null;
  });

  res.json({ message: "Facebook Live started!" });
});

app.post("/api/stop-live", (req, res) => {
  if (!ffmpegProcess) return res.status(400).json({ error: "No live stream running" });
  ffmpegProcess.kill("SIGINT");
  ffmpegProcess = null;
  res.json({ message: "Live stopped." });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));