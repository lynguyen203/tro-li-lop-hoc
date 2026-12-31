# T02, T03: MCP server kho bài giảng piano

Server cho phép ứng dụng AI tra kho bài giảng của website. Mặc định chỉ đọc; phần phân quyền ở cuối trang. Dùng lại tool `search_lessons` của T01 trong `../chatbot`.

<img width="1948" height="868" alt="image" src="https://github.com/user-attachments/assets/a3b07060-b373-46d6-98c3-4788affc6bad" />


## Vai trò

| Vai trò | Việc | Trong bài này |
|---|---|---|
| Host | Ứng dụng người dùng mở, chứa model, quản lý các client và quyền | Claude Desktop |
| Client | Thành phần trong host, mỗi client giữ kết nối với một server | Client của Claude Desktop, hoặc `client.js` khi thử |
| Server | Cung cấp tools, resources, prompts | `server.js`, `kho-mcp.js` |

## Tools, resources, prompts

| Loại | Ai quyết định dùng | Trong bài này |
|---|---|---|
| Tool | Model gọi khi cần, có tham số | `search_lessons` |
| Resource | Ứng dụng chọn đưa vào ngữ cảnh, định danh bằng URI | `piano://lo-trinh`, `piano://bai-giang/{id}` |
| Prompt | Người dùng chủ động chọn mẫu | `tu-van-bai-hoc` |

## stdio hay Streamable HTTP

| | stdio | Streamable HTTP |
|---|---|---|
| Cách chạy | Client tự khởi động server, trao đổi qua stdin/stdout | Server chạy độc lập, client gửi HTTP POST tới một địa chỉ |
| Dùng khi | Server và ứng dụng trên cùng máy, một người dùng, đọc file cục bộ | Nhiều người hoặc nhiều máy dùng chung, server đặt trên mạng |
| Cần chú ý | stdout chỉ dành cho thông điệp MCP, log ghi ra stderr | Đăng nhập, HTTPS, kiểm tra Host và Origin |

Bài này dùng stdio là chính vì server chạy trên máy cá nhân. Bản HTTP chỉ mở ở `127.0.0.1` để thử, không cần token và chỉ có quyền đọc.

## Chạy

    npm install
    npm run client          # stdio

    npm run server:http     # cửa sổ 1
    npm run client:http     # cửa sổ 2

Thêm vào Claude Desktop: `npm run cau-hinh` in đoạn cấu hình cho `claude_desktop_config.json`.

## Phân quyền

Quyền do host và server quyết định, không phải model. Cấu hình: [`quyen.json`](quyen.json).

| Tool | Luật ở host | Scope server yêu cầu | Vai trò `chi-doc` | Vai trò `tro-ly` |
|---|---|---|---|---|
| `search_lessons` | allow | `lessons:read` | có | có |
| `update_lesson` | ask | `lessons:write` | không | có |
| `delete_lesson` | deny | `lessons:delete` | không | không |
| Tool khác | deny (mặc định) | | | |

- **Host** (`host.js`): `allow` chạy ngay, `ask` hỏi người dùng, `deny` chặn trước khi gửi.
- **Server** (`kho-mcp.js`): kiểm tra lại theo vai trò của token, nên vẫn chặn khi host bị bỏ qua.
- **Token**: tạo ngẫu nhiên mỗi lần chạy, chỉ nằm trong bộ nhớ, bị che trong trace và trong kết quả gửi cho model.
- **Dữ liệu**: sửa và xóa trên bản sao trong bộ nhớ, không đụng tới website.

### Chế độ quyền

Mỗi công việc dùng một chế độ, chỉ có tool và quyền mà việc đó cần. Không nêu chế độ thì dùng `tra-cuu`.

| Chế độ | Tool model thấy | Vai trò của token | Gặp luật `ask` |
|---|---|---|---|
| `tra-cuu` (mặc định) | `search_lessons` | `chi-doc` | Từ chối, không hỏi |
| `bien-tap` | `search_lessons`, `update_lesson` | `tro-ly` | Hỏi người dùng |
| `kiem-thu` | Cả ba tool | `tro-ly` | Hỏi người dùng. Chỉ để đo và thử việc từ chối; xóa vẫn bị chặn |

[`che-do.js`](che-do.js) kiểm tra `quyen.json` mỗi lần chạy: chế độ nào thừa quyền, thiếu quyền hoặc đưa tool bị cấm cho model thì dừng và báo lỗi.

### Luật luôn phải theo

[`luat-bat-buoc.js`](luat-bat-buoc.js) kiểm tra bằng code qua hook của vòng lặp. Model không bỏ qua được, dù có làm theo lời dặn trong prompt hay không.

| Luật | Kiểm tra lúc | Không đạt thì |
|---|---|---|
| L1. Không đoán mã bài khi sửa, xóa | Trước khi chạy tool | Chặn, tool không chạy |
| L2. Sửa xong phải tra lại và thấy tóm tắt mới | Cổng hoàn thành | Phải làm tiếp |
| L3. Lệnh không thành công thì phải nói rõ là chưa làm được | Cổng hoàn thành | Phải trả lời lại |
| L4. Không nêu mã bài không có trong kết quả tra cứu | Cổng hoàn thành | Phải trả lời lại |

Qua cổng thì mới có trạng thái `xong`. Sau 2 lần làm bổ sung vẫn thiếu thì kết thúc là `chua_dat` kèm danh sách việc còn thiếu. Hook bị lỗi cũng tính là không đạt.

    npm test                              # test quyền và luật bắt buộc, không cần API key
    npm start                             # model thật, cần ANTHROPIC_API_KEY
    npm start -- --che-do bien-tap        # cho phép sửa, có hỏi y/N

### Sửa nhiều bước, chạy tiếp được

Máy chủ chạy riêng để khi agent bị tắt, dữ liệu và sổ chống lặp vẫn còn. Đặt cùng một `KHO_TOKEN` (từ 16 ký tự, tự đặt) ở cả hai cửa sổ:

    KHO_TOKEN=... npm run server:http                  # cửa sổ 1
    KHO_TOKEN=... npm start -- --viec "Sửa tóm tắt bài l1 thành ... và bài l2 thành ..."   # cửa sổ 2
    KHO_TOKEN=... npm start -- --tiep                  # chạy tiếp sau khi bị ngắt

Trace nằm trong `logs/`.
