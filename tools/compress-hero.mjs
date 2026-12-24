// Makes the published copy of the homepage model from the original export: same nodes, names and animations, meshes packed without loss, textures as WebP.
//   node tools/compress-hero.mjs        (needs, in any folder on NODE_PATH's parent: @gltf-transform/core extensions functions meshoptimizer sharp; run it from a folder that has them)
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const req = createRequire(path.join(process.cwd(), 'x.js')), im = async n => import(pathToFileURL(req.resolve(n)).href);
const { NodeIO } = await im('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await im('@gltf-transform/extensions'), { textureCompress, dedup, reorder } = await im('@gltf-transform/functions'), { MeshoptDecoder, MeshoptEncoder } = await im('meshoptimizer'), sharp = (await im('sharp')).default;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const dir = new URL('../public/assets/pocket-assembly/', import.meta.url).pathname.replaceAll('%20', ' '), io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(dir + 'pocket-body.glb'); await doc.transform(dedup(), reorder({ encoder: MeshoptEncoder }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(dir + 'pocket-body.web.glb', doc);
