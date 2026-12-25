// TapTurf Replay's asset pack (public/replay/), from the CC0 Quaternius downloads. Offline tool, not part of the
// site's build: run it in a scratch folder with its own dev packages, then copy nothing but its output.
//   npm i @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 sharp@0.33 meshoptimizer@0.22
//   UBC=<Universal Base Characters [Standard] folder> UAL=<folder with UAL1_Standard.glb, UAL2_Standard.glb> \
//     node scripts/replay-assets.mjs public/replay
// Characters: textures to 1024 px JPEG (eyes PNG), hair textures shared, normal map names fixed, no quantization
// (the kit is made by reshaping the body in metres at runtime). Clips: a subset, rotations only (plus pelvis and
// root), meshopt compressed. Licences: public/replay/CREDITS.txt.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';

const SRC = process.env.UBC;
const UAL = process.env.UAL;
const OUT = process.argv[2];
const TMP = path.join(process.env.TMPDIR || '/tmp', 'replay-assets-tmp');
if (!SRC || !UAL || !OUT) throw new Error('UBC and UAL folders and an output folder are needed: see the header');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });
for (const f of fs.readdirSync(SRC)) fs.copyFileSync(path.join(SRC, f), path.join(TMP, f));
// The body's file names its normal maps with a doubled extension; the files are there under their plain names.
fs.copyFileSync(path.join(TMP, 'T_Hair_1_Normal.png'), path.join(TMP, 'T_Hair_1_Normal_png.png'));
fs.copyFileSync(path.join(TMP, 'T_Eye_Normal.png'), path.join(TMP, 'T_Eye_Normal_png.png'));

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
async function shrink(doc) {
  for (const t of doc.getRoot().listTextures()) {
    const img = t.getImage();
    const name = t.getName() || t.getURI();
    const isNormal = /normal/i.test(name);
    const isRough = /rough/i.test(name);
    const meta = await sharp(Buffer.from(img)).metadata();
    const size = isRough ? 512 : meta.width > 1024 ? 1024 : meta.width;
    let s = sharp(Buffer.from(img)).resize(size, size);
    if (meta.hasAlpha && meta.channels === 4 && !isNormal) {
      t.setImage(new Uint8Array(await s.png({ compressionLevel: 9 }).toBuffer())).setMimeType('image/png');
    } else {
      t.setImage(new Uint8Array(await s.removeAlpha().jpeg({ quality: isNormal ? 90 : 86, mozjpeg: true }).toBuffer())).setMimeType('image/jpeg');
      t.setURI(t.getURI().replace(/\.png$/i, '.jpg'));
    }
  }
}
for (const [src, out] of [
  ['Superhero_Male_FullBody.gltf', 'ubc-male.glb'],
  ['Hair_SimpleParted.gltf', 'hair-parted.glb'],
  ['Hair_Buzzed.gltf', 'hair-buzzed.glb'],
  ['Hair_Beard.gltf', 'beard-full.glb'],
  ['Eyebrows_Regular.gltf', 'brows.glb'],
]) {
  const doc = await io.read(path.join(TMP, src));
  doc.getRoot().listAnimations().forEach((a) => a.dispose());
  // Hair, beard and brows share the body file's hair material at runtime: their own copies of its textures go.
  if (src !== 'Superhero_Male_FullBody.gltf') for (const t of doc.getRoot().listTextures()) t.dispose();
  await shrink(doc);
  // No meshopt here: it quantizes positions, and the players' kit is made by reshaping the body in metres at runtime.
  await doc.transform(dedup(), prune());
  await io.write(path.join(OUT, out), doc);
  console.log(out, (fs.statSync(path.join(OUT, out)).size / 1024).toFixed(0), 'KB');
}
// The light skin, blended with the dark one in the shader for each player's tone.
await sharp(path.join(TMP, 'T_Superhero_Male_Ligh.png')).resize(1024, 1024).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(OUT, 'skin-light.jpg'));
console.log('skin-light.jpg', (fs.statSync(path.join(OUT, 'skin-light.jpg')).size / 1024).toFixed(0), 'KB');

const KEEP = {
  'UAL1_Standard.glb': ['Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Walk_Loop', 'Crouch_Idle_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Idle_Talking_Loop', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Sitting_Exit', 'Roll', 'Dance_Loop', 'Interact'],
  'UAL2_Standard.glb': ['Idle_FoldArms_Loop', 'Yes', 'Idle_No_Loop', 'OverhandThrow', 'Slide_Start', 'Slide_Loop', 'Slide_Exit', 'Idle_Rail_Call', 'NinjaJump_Start', 'NinjaJump_Land', 'Consume'],
};
for (const [src, keep] of Object.entries(KEEP)) {
  const doc = await io.read(path.join(UAL, src));
  for (const a of doc.getRoot().listAnimations()) if (!keep.includes(a.getName())) a.dispose();
  // Only rotations move a bone here, and the pelvis and root also move: other translation and every scale track is constant.
  for (const an of doc.getRoot().listAnimations())
    for (const ch of an.listChannels()) {
      const path = ch.getTargetPath();
      const name = ch.getTargetNode()?.getName() ?? '';
      if (path === 'scale' || (path === 'translation' && name !== 'pelvis' && name !== 'root')) {
        ch.getSampler()?.dispose();
        ch.dispose();
      }
    }
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  for (const s of doc.getRoot().listSkins()) s.dispose();
  await doc.transform(resample({ tolerance: 0.0004 }), dedup(), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const out = src.startsWith('UAL1') ? 'clips-1.glb' : 'clips-2.glb';
  await io.write(path.join(OUT, out), doc);
  console.log(out, (fs.statSync(path.join(OUT, out)).size / 1024).toFixed(0), 'KB', doc.getRoot().listAnimations().map((a) => a.getName()).join(','));
}
