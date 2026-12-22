// writes a yaw rotation + position (and uniform scale) straight into a 16-float matrix
export function setYaw(m, x, y, z, ry, sc = 1) {
  const c = Math.cos(ry) * sc, s = Math.sin(ry) * sc;
  m[0] = c; m[1] = 0; m[2] = -s; m[3] = 0; m[4] = 0; m[5] = sc; m[6] = 0; m[7] = 0; m[8] = s; m[9] = 0; m[10] = c; m[11] = 0; m[12] = x; m[13] = y; m[14] = z; m[15] = 1;
}
