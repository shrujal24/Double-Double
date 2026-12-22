// writes a yaw rotation + position (and uniform scale) straight into a 16-float matrix
// slope: rise per metre in the direction it faces, so vehicles stand square on a hill
export function setYaw(m, x, y, z, ry, sc = 1, slope = 0) {
  const c = Math.cos(ry) * sc, s = Math.sin(ry) * sc, k = slope ? 1 / Math.sqrt(1 + slope * slope) : 1, q = slope * k;
  m[0] = c; m[1] = 0; m[2] = -s; m[3] = 0; m[4] = -s * q; m[5] = sc * k; m[6] = -c * q; m[7] = 0; m[8] = s * k; m[9] = sc * q; m[10] = c * k; m[11] = 0; m[12] = x; m[13] = y; m[14] = z; m[15] = 1;
}
