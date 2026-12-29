# T03: MCP permissions

Quyền do host và server quyết định, không phải model. Cấu hình quyền: [`quyen.json`](quyen.json).

| Tool | Luật ở host | Scope server yêu cầu | Vai trò `chi-doc` | Vai trò `tro-ly` |
|---|---|---|---|---|
| `search_lessons` | allow | `lessons:read` | có | có |
| `update_lesson` | ask | `lessons:write` | không | có |
| `delete_lesson` | deny | `lessons:delete` | không | không |
| Tool khác | deny (mặc định) | | | |

- **Host** (`host.js`): `allow` chạy ngay, `ask` hỏi người dùng, `deny` chặn trước khi gửi.
- **Server** (`server.js`): đọc vai trò từ token và kiểm tra scope lại từ đầu, nên vẫn chặn khi host bị bỏ qua.
- **Token**: tạo ngẫu nhiên mỗi lần chạy, chỉ nằm trong bộ nhớ, bị che trong trace và trong kết quả gửi cho model.
- **Dữ liệu**: bản sao trong bộ nhớ, không sửa website.

## Chạy

    npm install
    npm test       # không cần API key
    npm start      # cần ANTHROPIC_API_KEY, có hỏi y/N

Trace được lưu trong `logs/`.
