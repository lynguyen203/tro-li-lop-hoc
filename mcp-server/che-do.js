// Chế độ quyền: mỗi công việc có bộ tool (tool belt), vai trò và cách xử lý luật "ask" riêng, khai báo trong quyen.json.

/** Lấy chế độ theo tên; bỏ trống thì dùng chế độ hẹp nhất. Tên lạ hoặc cấu hình thừa quyền thì báo lỗi, không tự nới quyền. */
export function layCheDo(quyen, ten = quyen.che_do_mac_dinh) {
  if (!Object.hasOwn(quyen.che_do, ten)) throw new Error(`Không có chế độ '${ten}'. Chế độ hiện có: ${Object.keys(quyen.che_do).join(', ')}.`);
  const loi = kiemTraQuyen(quyen);
  if (loi.length) throw new Error(`quyen.json chưa đúng nguyên tắc quyền tối thiểu:\n- ${loi.join('\n- ')}`);
  return { ten, ...quyen.che_do[ten] };
}

/** Kiểm tra quyền tối thiểu: mỗi chế độ có vừa đủ quyền cho bộ tool của nó, không thiếu, không thừa. */
export function kiemTraQuyen(quyen) {
  const loi = [], { host, server, che_do, che_do_mac_dinh } = quyen;
  if (host.mac_dinh !== 'deny') loi.push('host.mac_dinh phải là deny');
  if (!Object.hasOwn(che_do, che_do_mac_dinh)) loi.push(`không có chế độ mặc định '${che_do_mac_dinh}'`);
  else if (che_do[che_do_mac_dinh].tools.some(t => host.tools[t] !== 'allow')) loi.push(`chế độ mặc định '${che_do_mac_dinh}' chỉ được chứa tool có luật allow`);
  for (const [ten, c] of Object.entries(che_do)) {
    const scopes = server.vai_tro[c.vai_tro];
    if (!scopes) { loi.push(`${ten}: không có vai trò '${c.vai_tro}'`); continue; }
    if (!['hoi', 'tu_choi'].includes(c.khi_ask)) loi.push(`${ten}: khi_ask phải là hoi hoặc tu_choi`);
    const can = new Set(c.tools.map(t => server.scope_can_co[t]));
    for (const s of scopes) if (!can.has(s)) loi.push(`${ten}: vai trò '${c.vai_tro}' thừa quyền ${s}`);
    for (const t of c.tools) {
      const luat = host.tools[t];
      if (!luat || !server.scope_can_co[t]) { loi.push(`${ten}: tool ${t} chưa khai báo luật hoặc scope`); continue; }
      if (c.chi_kiem_thu) continue;
      if (luat === 'deny') loi.push(`${ten}: không đưa tool bị cấm ${t} cho model`);
      else if (luat === 'ask' && c.khi_ask === 'tu_choi') loi.push(`${ten}: ${t} luôn bị từ chối nên không cần đưa cho model`);
      if (!scopes.includes(server.scope_can_co[t])) loi.push(`${ten}: vai trò '${c.vai_tro}' thiếu quyền cho ${t}`);
    }
  }
  return loi;
}
