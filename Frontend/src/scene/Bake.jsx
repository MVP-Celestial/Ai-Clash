import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const KEEP = ['position', 'normal', 'uv']

// Copy a mesh's geometry into the group's space, in a form that merges with any other.
function flatten(mesh, toGroup, out) {
  const base = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
  for (const name of Object.keys(base.attributes)) if (!KEEP.includes(name)) base.deleteAttribute(name)
  base.clearGroups()
  const local = new THREE.Matrix4().multiplyMatrices(toGroup, mesh.matrixWorld)
  if (!mesh.isInstancedMesh) {
    out.push(base.applyMatrix4(local))
    return
  }
  const m = new THREE.Matrix4()
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m)
    out.push(base.clone().applyMatrix4(m.premultiply(local)))
  }
  base.dispose()
}

// Parts are written as many small meshes. This joins the ones that never move into
// one mesh per material, so a machine costs a handful of draw calls instead of a hundred.
// Anything inside a group with userData.live is left alone.
export function Bake({ children }) {
  const source = useRef()
  const target = useRef()

  useLayoutEffect(() => {
    const root = source.current
    const into = target.current
    root.updateWorldMatrix(true, true)
    const toGroup = root.matrixWorld.clone().invert()
    const byMaterial = new Map()
    const hidden = []

    const visit = (o) => {
      if (o.userData.live) return
      if (o.isMesh) {
        const key = `${o.material.uuid}-${o.castShadow}`
        if (!byMaterial.has(key)) byMaterial.set(key, { material: o.material, cast: o.castShadow, parts: [] })
        flatten(o, toGroup, byMaterial.get(key).parts)
        o.visible = false
        hidden.push(o)
      }
      o.children.forEach(visit)
    }
    visit(root)

    const merged = [...byMaterial.values()].map(({ material, cast, parts }) => {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material)
      parts.forEach((g) => g.dispose())
      mesh.castShadow = cast
      mesh.receiveShadow = true
      mesh.raycast = () => {}
      into.add(mesh)
      return mesh
    })
    return () => {
      merged.forEach((m) => { m.removeFromParent(); m.geometry.dispose() })
      hidden.forEach((o) => { o.visible = true })
    }
  }, [])

  return (
    <>
      <group ref={source}>{children}</group>
      <group ref={target} />
    </>
  )
}
