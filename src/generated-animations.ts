import * as THREE from 'three';

/**
 * Locally authored presentation clips. Call once for each independently cloned
 * model, before starting its mixer. Tracks use the actual instance UUIDs so
 * duplicated source names and independent actors cannot cross-bind.
 *
 * hit: LoopOnce, then blend back to idle. faint: LoopOnce + clampWhenFinished.
 * Magnezone and Mega X also receive idle/walk/attack. All timing is visual only.
 * Keep board position/facing on an outer actor group; never use these clips as
 * authoritative movement or damage callbacks.
 */
export function createSupplementalClips(root: THREE.Object3D, species: string): THREE.AnimationClip[] {
  const cached = clipCache.get(root);
  if (cached) return cached;
  const nodes: THREE.Object3D[] = [];
  root.traverse(node => nodes.push(node));
  const find = (...patterns: RegExp[]) => patterns.flatMap(pattern => nodes.filter(n => pattern.test(n.name)));
  const unique = (list: THREE.Object3D[]) => [...new Set(list)];
  const body = find(/^waist(?:_\d+)?$/i).slice(0, 1);
  const heads = find(/^head(?:_[abc])?$/i).slice(0, 3);
  const arms = unique(find(/^(?:left|right)_arm(?:_[ab])?_01$/i, /^[lr]arm2?$/i, /^(?:left|right)_(?:arm|hand)(?:_[ab]|_[13])?$/i));
  const knees = find(/^(?:left|right)_leg(?:_0[12])?$/i, /^[lr](?:leg|thigh)$/i);
  const accents = unique(find(/^(?:left|right)_ear(?:_01)?$/i, /^(?:left|right)_feeler_[ab]_01$/i,
    /^(?:left|right)_wing_a_01$/i, /^tail_01$/i, /^feeler_01$/i));
  const set = (name: string, duration: number, tracks: THREE.KeyframeTrack[]) => new THREE.AnimationClip(name, duration, tracks);
  let clips: THREE.AnimationClip[];

  if (species === 'charizard-mega-x') {
    clips = createMegaMorphClips(root, set);
  } else {
    const hitTimes = [0, .065, .17, .34];
    const hit: THREE.KeyframeTrack[] = [];
    for (const node of body) hit.push(rotationTrack(node, hitTimes, [0, -.19, .07, 0], 'z'));
    for (const node of heads) hit.push(rotationTrack(node, hitTimes, [0, .28, -.08, 0], 'y'));
    for (const node of arms) hit.push(rotationTrack(node, hitTimes, [0, side(node) * .25, side(node) * -.08, 0], 'z'));
    for (const node of accents) hit.push(rotationTrack(node, hitTimes, [0, side(node) * -.3, side(node) * .12, 0], 'y'));
    const faintTimes = [0, .16, .52, .95];
    const faint: THREE.KeyframeTrack[] = [];
    for (const node of body) faint.push(rotationTrack(node, faintTimes, [0, -.2, -.92, -1.2], 'z'));
    for (const node of heads) faint.push(rotationTrack(node, faintTimes, [0, .12, .42, .5], 'y'));
    for (const node of arms) faint.push(rotationTrack(node, faintTimes, [0, side(node) * .15, side(node) * .6, side(node) * .7], 'z'));
    for (const node of knees) faint.push(rotationTrack(node, faintTimes, [0, .05, .4, .5], 'y'));
    for (const node of accents) faint.push(rotationTrack(node, faintTimes, [0, -.1, -.45, -.55], 'y'));
    clips = [set('hit', .34, hit), set('faint', .95, faint)];
    if (species === 'magnezone') clips.push(...createMagnezoneClips(root, set));
  }
  root.userData.supplementalAnimation = {
    author: 'Leaguebound', version: 1, species,
    method: species === 'charizard-mega-x' ? 'spatial-wing-arm-morphs-on-unrigged-source' : 'existing-anatomical-bone-tracks',
    note: 'Authored prototype motions; visual quality requires in-game review.',
  };
  clipCache.set(root, clips);
  return clips;
}

const clipCache = new WeakMap<THREE.Object3D, THREE.AnimationClip[]>();
type ClipFactory = (name: string, duration: number, tracks: THREE.KeyframeTrack[]) => THREE.AnimationClip;
type Axis = 'x' | 'y' | 'z';
const axes = {x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1)};
function side(node: THREE.Object3D) { return /^(?:right|R[A-Z])/.test(node.name) ? -1 : 1; }

function rotationTrack(node: THREE.Object3D, times: number[], angles: number[], axis: Axis) {
  const rest = node.quaternion.clone();
  const values = angles.flatMap(angle => rest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(axes[axis], angle)).toArray());
  return new THREE.QuaternionKeyframeTrack(`${node.uuid}.quaternion`, times, values);
}

function positionTrack(node: THREE.Object3D, times: number[], offsets: THREE.Vector3[]) {
  return new THREE.VectorKeyframeTrack(`${node.uuid}.position`, times, offsets.flatMap(v => node.position.clone().add(v).toArray()));
}

function createMagnezoneClips(root: THREE.Object3D, make: ClipFactory) {
  const waist = root.getObjectByName('waist_12');
  const magnets = ['left_hand_1', 'right_hand_3'].map(n => root.getObjectByName(n)).filter((n): n is THREE.Object3D => !!n);
  const antennae = ['left_feeler_4', 'right_feeler_5', 'feeler_7'].map(n => root.getObjectByName(n)).filter((n): n is THREE.Object3D => !!n);
  const eye = root.getObjectByName('eyeball_8');
  const idleTimes = [0, .6, 1.2, 1.8, 2.4];
  const walkTimes = [0, .2, .4, .6, .8];
  const attackTimes = [0, .16, .32, .46, .75];
  const idle: THREE.KeyframeTrack[] = [], walk: THREE.KeyframeTrack[] = [], attack: THREE.KeyframeTrack[] = [];
  for (const magnet of magnets) {
    const s = side(magnet);
    idle.push(rotationTrack(magnet, idleTimes, [0, s * .22, 0, -s * .22, 0], 'z'));
    walk.push(rotationTrack(magnet, walkTimes, [0, s * .45, 0, -s * .45, 0], 'z'));
    attack.push(rotationTrack(magnet, attackTimes, [0, -s * .5, s * .8, s * .45, 0], 'y'));
    attack.push(positionTrack(magnet, attackTimes,
      [0, .1, -.15, -.08, 0].map(x => new THREE.Vector3(x * s, 0, 0))));
  }
  for (const antenna of antennae) {
    const s = side(antenna);
    idle.push(rotationTrack(antenna, idleTimes, [0, -.08, 0, .08, 0], 'x'));
    walk.push(rotationTrack(antenna, walkTimes, [0, s * .18, 0, -s * .18, 0], 'x'));
    attack.push(rotationTrack(antenna, attackTimes, [0, -.2, .35, .1, 0], 'x'));
  }
  if (waist) {
    idle.push(rotationTrack(waist, idleTimes, [0, .035, 0, -.035, 0], 'z'));
    walk.push(rotationTrack(waist, walkTimes, [0, .09, 0, -.09, 0], 'z'));
    attack.push(rotationTrack(waist, attackTimes, [0, -.12, .22, .1, 0], 'x'));
  }
  if (eye) idle.push(rotationTrack(eye, idleTimes, [0, .14, 0, -.14, 0], 'y'));
  return [make('idle', 2.4, idle), make('walk', .8, walk), make('attack', .75, attack)];
}

/**
 * This source has no rig and material meshes are not anatomical limbs. Author
 * smooth, continuous local deformations across every material mesh instead of
 * rotating whole material groups and pulling the character apart. Source local
 * axes are X left/right, Y depth, Z up. This is a prototype morph rig, not an
 * assertion that an original Mega X animation or skeleton was discovered.
 */
function createMegaMorphClips(root: THREE.Object3D, make: ClipFactory) {
  const meshes: THREE.Mesh[] = [];
  root.traverse(node => { if ((node as THREE.Mesh).isMesh) meshes.push(node as THREE.Mesh); });
  const morphNames = ['leagueWingFold', 'leagueArmStrike', 'leagueHeadRecoil'];
  const prepared: {mesh: THREE.Mesh; indices: number[]}[] = [];
  for (const mesh of meshes) {
    if (!mesh.geometry.getAttribute('position')) continue;
    const geometry = mesh.geometry.clone(); // Never mutate cached GLB geometry shared by other actors.
    const base = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const existing = geometry.morphAttributes.position ?? [];
    if (existing.length) continue; // Preserve an unexpected future source revision's existing morph contract.
    const morphs: THREE.Float32BufferAttribute[] = [], normalMorphs: THREE.Float32BufferAttribute[] = [];
    for (let kind = 0; kind < morphNames.length; kind++) {
      const delta = new Float32Array(base.count * 3);
      const displaced = new Float32Array(base.count * 3);
      for (let i = 0; i < base.count; i++) {
        const point = new THREE.Vector3(base.getX(i), base.getY(i), base.getZ(i));
        const target = deformMega(point, kind);
        displaced.set(target.toArray(), i * 3);
        delta.set(target.sub(point).toArray(), i * 3);
      }
      const attribute = new THREE.Float32BufferAttribute(delta, 3);
      attribute.name = morphNames[kind];
      morphs.push(attribute);
      if (normals) {
        const temporary = new THREE.BufferGeometry();
        if (geometry.index) temporary.setIndex(geometry.index.clone());
        temporary.setAttribute('position', new THREE.Float32BufferAttribute(displaced, 3));
        temporary.computeVertexNormals();
        const deformedNormals = temporary.getAttribute('normal');
        const normalDelta = new Float32Array(normals.count * 3);
        for (let i = 0; i < normals.count; i++) normalDelta.set([
          deformedNormals.getX(i) - normals.getX(i), deformedNormals.getY(i) - normals.getY(i), deformedNormals.getZ(i) - normals.getZ(i),
        ], i * 3);
        const normalAttribute = new THREE.Float32BufferAttribute(normalDelta, 3);
        normalAttribute.name = morphNames[kind];
        normalMorphs.push(normalAttribute);
        temporary.dispose();
      }
    }
    geometry.morphAttributes.position = morphs;
    if (normalMorphs.length === morphs.length) geometry.morphAttributes.normal = normalMorphs;
    geometry.morphTargetsRelative = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    geometry.userData.leagueboundOwnedMorphGeometry = true;
    mesh.geometry = geometry;
    mesh.updateMorphTargets();
    prepared.push({mesh, indices: morphNames.map(n => mesh.morphTargetDictionary![n])});
  }
  const tracks = (times: number[], poses: number[][]) => prepared.flatMap(({mesh, indices}) => indices.map((index, kind) =>
    new THREE.NumberKeyframeTrack(`${mesh.uuid}.morphTargetInfluences[${index}]`, times, poses[kind])));
  const idleTimes = [0, .6, 1.2, 1.8, 2.4];
  const walkTimes = [0, .2, .4, .6, .8];
  const attackTimes = [0, .15, .3, .46, .8];
  const hitTimes = [0, .065, .17, .34];
  const faintTimes = [0, .18, .6, 1.1];
  const hit = tracks(hitTimes, [[0, .3, -.08, 0], [0, -.15, .08, 0], [0, .8, -.2, 0]]);
  const faint = tracks(faintTimes, [[0, .3, 1, 1], [0, -.15, -.4, -.4], [0, .1, .8, .8]]);
  // A full-body collapse accompanies folded wings and dropped arms/head.
  faint.push(rotationTrack(root, faintTimes, [0, -.1, -.75, -1.25], 'x'));
  return [
    make('hit', .34, hit), make('faint', 1.1, faint),
    make('idle', 2.4, tracks(idleTimes, [[0, .12, 0, -.08, 0], [0, .03, 0, -.03, 0], [0, 0, .025, 0, 0]])),
    make('walk', .8, tracks(walkTimes, [[0, .45, 0, -.2, 0], [0, .2, 0, -.2, 0], [0, .08, 0, -.08, 0]])),
    make('attack', .8, tracks(attackTimes, [[0, -.25, .7, .35, 0], [0, -.3, 1, .6, 0], [0, -.1, .25, .1, 0]])),
  ];
}

function ramp(value: number, low: number, high: number) {
  const t = THREE.MathUtils.clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

function deformMega(point: THREE.Vector3, kind: number) {
  const result = point.clone(), side = point.x < 0 ? -1 : 1;
  if (kind === 0) {
    const weight = ramp(Math.abs(point.x), 1.35, 2.6) * ramp(point.z, 3.1, 4.2) * ramp(point.y, -.6, .5);
    const pivot = new THREE.Vector3(side * 1.35, .6, 4.3);
    result.sub(pivot).applyAxisAngle(axes.y, side * .65 * weight).add(pivot);
  } else if (kind === 1) {
    const weight = ramp(Math.abs(point.x), .75, 1.5) * (1 - ramp(Math.abs(point.x), 3.1, 4))
      * ramp(point.z, 1.8, 3) * (1 - ramp(point.z, 4.3, 5.1)) * (1 - ramp(point.y, .3, 1.5));
    const pivot = new THREE.Vector3(side * 1.1, -.1, 4);
    result.sub(pivot).applyAxisAngle(axes.x, -.7 * weight).add(pivot);
    result.y -= .35 * weight;
  } else {
    const weight = ramp(point.z, 4.8, 6) * (1 - ramp(Math.abs(point.x), 1.1, 1.9)) * (1 - ramp(point.y, .3, 1.6));
    const pivot = new THREE.Vector3(0, -.7, 4.7);
    result.sub(pivot).applyAxisAngle(axes.x, -.25 * weight).add(pivot);
  }
  return result;
}
