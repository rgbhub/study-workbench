"""Offline smoke tests. Use GPT-SoVITS/venv/Scripts/python.exe -B pipeline/tests/video_flow.py."""
from array import array
import json
import math
from pathlib import Path
import sys
import tempfile
import unittest
import wave

import av
root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / 'study-video-studio/engine/scripts'))
import validate_episode as checks
import local_gsv_finalize as final
import sync_audio_and_mix as mix
import batch_finalize as batch
import cloud_render_bridge as bridge
import zipfile


def write_wav(path, samples):
    with wave.open(str(path), 'wb') as w:
        w.setparams((1, 2, 48000, 0, 'NONE', ''))
        w.writeframes(array('h', samples).tobytes())


class VideoFlow(unittest.TestCase):
    def test_words(self):
        rules, suffix = checks.load_domain_rules("bio")
        visual = checks.make_visual_paren_re(suffix)
        for subtitle, spoken, ok in [
            ("钾浓度是外面的二十倍。", "钾浓度是外面的五十倍。", False),
            ("移出三个钠离子。", "移出两个钠离子。", False),
            ("电压为-70毫伏", "电压为七十毫伏", False),
            ("电压为-70毫伏", "电压为负七十毫伏", True),
            ("电压为负七十毫伏", "电压为正七十毫伏", False),
        ]:
            errors = []
            checks.check_spoken_subtitle_parity(subtitle, spoken, 'T', rules, visual, errors, [])
            self.assertEqual(not errors, ok, (subtitle, spoken, errors))

    def test_order(self):
        text = dict(subtitleText="一", ttsText="一")
        doc = dict(episodeId="E", segments=[dict(segId="P01", **text)])
        tl = dict(episodeId="E", shots=[dict(shotId="S01", **text)])
        self.assertFalse(checks.check_script_timeline(doc, tl))
        tl["shots"][0]["shotId"] = "S02"
        self.assertTrue(checks.check_script_timeline(doc, tl))
        tl["shots"][0].update(segId="P01")
        self.assertFalse(checks.check_script_timeline(doc, tl))
        tl["shots"][0].update(subtitleText="二")
        self.assertTrue(checks.check_script_timeline(doc, tl))

    def test_invalid_wav(self):
        with tempfile.TemporaryDirectory() as temp:
            f = Path(temp) / "t.wav"
            for samples in ([], [0]*1000, [400]*1000, [0,1]*500):
                write_wav(f, samples)
                with self.assertRaises(ValueError):
                    mix.read_wav_mono_float(f)
            write_wav(f, [1000, -1000]*500)
            self.assertEqual(mix.read_wav_mono_float(f)[0], 48000)
            f.write_bytes(f.read_bytes()[:-20])
            with self.assertRaises(ValueError):
                mix.read_wav_mono_float(f)

    def test_stretch(self):
        old = [dict(shotId="S01", beats=4), dict(shotId="S02", beats=4)]
        new = [dict(shotId="S01", beats=8), old[1]]
        frames = final.build_elastic_frame_map(old, new, 15, 120)
        self.assertEqual(frames, list(range(60)) + [59]*60 + list(range(60,120)))
        for modified, n in [(new[::-1],120), (new[1:],120), (new,180)]:
            with self.assertRaises(ValueError):
                final.build_elastic_frame_map(old, modified, 15, n)

    def test_encoding(self):
        # Tiny synthetic fixture reproduces the I-frame flag from the PNG decoder.
        def frames():
            for i in range(60):
                frame = av.VideoFrame(96,54,'rgb24')
                frame.planes[0].update(bytes([40 + i // 30])*frame.planes[0].buffer_size)
                frame.pict_type = av.video.frame.PictureType.I
                yield frame
        with tempfile.TemporaryDirectory() as temp:
            tmp = Path(temp)
            wav, video = tmp/'tone.wav', tmp/'fixture.mp4'
            write_wav(wav, (int(1200*math.sin(i*.03)) for i in range(96000)))
            final.mux_frames_iter_with_wav(frames(),60,30,wav,video)
            with av.open(str(video)) as c:
                keys = [f.key_frame for f in c.decode(video=0)]
            self.assertEqual(len(keys),60)
            self.assertTrue(0 < sum(keys) < 10)
            script = tmp/'script.json'
            script.write_text('{}',encoding='utf8')
            tl = dict(episodeId='fixture',totalFrames=60,totalSec=2)
            final.publish_manifest(video,script,tl,'math','fixture',final.sha256_of(script))
            manifest = json.loads((tmp/'final_manifest.json').read_text('utf8'))
            self.assertEqual(manifest['videoSha256'],final.sha256_of(video))
            with self.assertRaises(RuntimeError):
                final.publish_manifest(video,script,dict(tl,totalFrames=59),'math','fixture',final.sha256_of(script))

    def _make_sample_mp4(self, wav_path: Path, mp4_path: Path, n_frames: int = 60):
        def frames():
            for i in range(n_frames):
                frame = av.VideoFrame(96, 54, 'rgb24')
                frame.planes[0].update(bytes([50 + i // 30]) * frame.planes[0].buffer_size)
                frame.pict_type = av.video.frame.PictureType.I
                yield frame
        write_wav(wav_path, (int(1200 * math.sin(i * 0.03)) for i in range(int(48000 * n_frames / 30))))
        final.mux_frames_iter_with_wav(frames(), n_frames, 30, wav_path, mp4_path)

    def test_batch_finalize_dry_run(self):
        with tempfile.TemporaryDirectory() as temp:
            ws = Path(temp)
            ch = ws / "ChTest"
            # Ep01 finalized & matching script; Ep02 unfinalized
            ep1 = ch / "ChTest-E01"
            ep2 = ch / "ChTest-E02"
            (ep1 / "01_文稿").mkdir(parents=True)
            (ep1 / "04_成片交付").mkdir(parents=True)
            (ep2 / "01_文稿").mkdir(parents=True)
            sc1 = ep1 / "01_文稿" / "04_script.json"
            sc2 = ep2 / "01_文稿" / "04_script.json"
            sc1.write_text(json.dumps({"episodeId": "ChTest-E01", "pack": "bio"}), encoding="utf-8")
            sc2.write_text(json.dumps({"episodeId": "ChTest-E02", "pack": "bio"}), encoding="utf-8")
            wav1 = ws / "t1.wav"
            mp4_1 = ep1 / "04_成片交付" / "ChTest-E01_ruanmei_1080p30.mp4"
            self._make_sample_mp4(wav1, mp4_1, 60)
            tl1 = {"episodeId": "ChTest-E01", "totalFrames": 60, "totalSec": 2.0}
            final.publish_manifest(mp4_1, sc1, tl1, "bio", "ruanmei", final.sha256_of(sc1))

            done1, reason1 = batch.is_episode_finalized(ep1, "ChTest-E01", "bio", "ruanmei")
            done2, reason2 = batch.is_episode_finalized(ep2, "ChTest-E02", "bio", "ruanmei")
            self.assertTrue(done1, reason1)
            self.assertFalse(done2, reason2)
            # Mutating script invalidates finalized state
            sc1.write_text(json.dumps({"episodeId": "ChTest-E01", "pack": "bio", "v": 2}), encoding="utf-8")
            done1_after, reason1_after = batch.is_episode_finalized(ep1, "ChTest-E01", "bio", "ruanmei")
            self.assertFalse(done1_after)
            self.assertEqual(reason1_after, "script_changed")

    def test_cloud_bridge_roundtrip(self):
        with tempfile.TemporaryDirectory() as temp:
            studio = Path(temp)
            engine = studio / "engine"
            ch = "ChBridge"
            ep = "ChBridge-E01"
            ws_dir = studio / "workspace" / ch
            bridge_dir = ws_dir / "_render_bridge"
            ep_src = engine / "src" / "episodes" / ep
            ep_src.mkdir(parents=True)
            (engine / "public" / "audio").mkdir(parents=True)
            (ws_dir / ep / "01_文稿").mkdir(parents=True)

            (ep_src / "Episode.tsx").write_text("export const Episode = () => null;\n", encoding="utf-8")
            script_path = ws_dir / ep / "01_文稿" / "04_script.json"
            script_path.write_text(json.dumps({"episodeId": ep, "pack": "math"}), encoding="utf-8")
            tl_path = ep_src / "timeline.json"
            tl_data = {
                "episodeId": ep,
                "fps": 30,
                "bpm": 120,
                "totalFrames": 60,
                "totalSec": 2.0,
                "hasAudioTrack": True,
                "pendingVideo": True,
                "timingMode": "local-gsv-ruanmei",
                "shots": [{"shotId": "S01", "beats": 4, "holdBeats": 1, "subtitleText": "测试"}],
            }
            tl_path.write_text(json.dumps(tl_data, ensure_ascii=False, indent=2), encoding="utf-8")
            wav_path = engine / "public" / "audio" / f"{ep}_mix_48k.wav"
            rendered_mp4 = studio / "cloud_out.mp4"
            self._make_sample_mp4(wav_path, rendered_mp4, 60)

            in_zip, meta = bridge.build_cloud_in_zip(engine, ws_dir, bridge_dir, ch, ep, "math", "ruanmei", 1.08)
            self.assertTrue(in_zip.is_file())
            self.assertEqual(meta["frames"], 60)

            # Simulate cloud rendering returning .cloud-out.zip
            out_zip = bridge_dir / f"{ep}.cloud-out.zip"
            out_meta = dict(meta, videoSha256=final.sha256_of(rendered_mp4))
            with zipfile.ZipFile(out_zip, "w") as zf:
                zf.write(rendered_mp4, f"{ep}_ruanmei_1080p30.mp4")
                zf.writestr("bridge.json", json.dumps(out_meta, ensure_ascii=False))

            res = bridge.accept_cloud_zip(out_zip, engine, ws_dir, pack_override="math")
            self.assertTrue(res["ok"])
            self.assertTrue((ws_dir / ep / "04_成片交付" / "final_manifest.json").is_file())
            tl_after = json.loads(tl_path.read_text(encoding="utf-8"))
            self.assertNotIn("pendingVideo", tl_after)

            # Refuses overwrite without explicit flag
            with self.assertRaises(FileExistsError):
                bridge.accept_cloud_zip(out_zip, engine, ws_dir, pack_override="math")

            # Tampered hash is rejected even with overwrite=True
            bad_zip = bridge_dir / f"{ep}.bad.zip"
            with zipfile.ZipFile(bad_zip, "w") as zf:
                zf.write(rendered_mp4, f"{ep}_ruanmei_1080p30.mp4")
                zf.writestr("bridge.json", json.dumps(dict(out_meta, videoSha256="0" * 64)))
            with self.assertRaises(RuntimeError):
                bridge.accept_cloud_zip(bad_zip, engine, ws_dir, pack_override="math", overwrite=True)


if __name__ == '__main__':
    unittest.main(verbosity=2)
