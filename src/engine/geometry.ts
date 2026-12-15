import {Mesh} from '@babylonjs/core/Meshes/mesh';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {VertexData} from '@babylonjs/core/Meshes/mesh.vertexData';
import type {Scene} from '@babylonjs/core/scene';
import {cornerNormals} from '../core/meshNormals';
import {projectUV} from '../core/uv';
import {terrainGeometry,readTerrain} from '../core/terrain';
import {createCharacterRig} from './characterRig';
import type {Entity} from '../core/project';
export function createPrimitive(e:Entity,scene:Scene):Mesh {
 const id=e.id;
 switch(e.kind){
 case 'terrain':{const g=terrainGeometry(readTerrain(e.terrain));const mesh=new Mesh(id,scene);const data=new VertexData();data.positions=g.positions;data.indices=g.indices;data.uvs=g.uvs;const normals:number[]=[];VertexData.ComputeNormals(g.positions,g.indices,normals);data.normals=normals;data.applyToMesh(mesh);return mesh;}
 case 'mesh':{const data=e.mesh;if(!data)throw Error('Missing mesh geometry');const mesh=new Mesh(id,scene);const vertexData=new VertexData();vertexData.positions=data.triangles.flatMap(face=>face.flatMap(i=>data.vertices[i]));vertexData.indices=Array.from({length:data.triangles.length*3},(_,i)=>i);vertexData.uvs=projectUV(data,e.uvProjection,e.uvTransform).flat();vertexData.normals=cornerNormals(data,e.smoothNormals,e.creaseDegrees).flat();vertexData.applyToMesh(mesh);return mesh;}
 case 'ground':return MeshBuilder.CreateGround(id,{width:12,height:12},scene);
 case 'sphere':return MeshBuilder.CreateSphere(id,{diameter:1.5},scene);
 case 'cylinder':return MeshBuilder.CreateCylinder(id,{height:1.5,diameter:1.5,tessellation:32},scene);
 case 'cone':return MeshBuilder.CreateCylinder(id,{height:1.5,diameterTop:0,diameterBottom:1.5,tessellation:32},scene);
 case 'torus':return MeshBuilder.CreateTorus(id,{diameter:1.1,thickness:.4,tessellation:32},scene);
 case 'character':return createCharacterRig(e,scene);
 default:return MeshBuilder.CreateBox(id,{size:1.5},scene);
 }
}
