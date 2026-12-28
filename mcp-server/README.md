# T02: MCP server kho bài giảng piano

Server cho phép ứng dụng AI tra kho bài giảng của website (chỉ đọc). Dùng lại tool `search_lessons` của T01 trong `../chatbot`.

<img width="1948" height="868" alt="image" src="https://github.com/user-attachments/assets/a3b07060-b373-46d6-98c3-4788affc6bad" />


## Vai trò

| Vai trò | Việc | Trong bài này |
|---|---|---|
| Host | Ứng dụng người dùng mở, chứa model, quản lý các client và quyền | Claude Desktop |
| Client | Thành phần trong host, mỗi client giữ kết nối với một server | Client của Claude Desktop, hoặc `client.js` khi thử |
| Server | Cung cấp tools, resources, prompts | `server.js` |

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

Bài này dùng stdio là chính vì server chạy trên máy cá nhân. Bản HTTP chỉ mở ở `127.0.0.1` để thử, chưa có đăng nhập.

## Chạy

    npm install
    npm run client          # stdio

    npm run server:http     # cửa sổ 1
    npm run client:http     # cửa sổ 2

Thêm vào Claude Desktop: `npm run cau-hinh` in đoạn cấu hình cho `claude_desktop_config.json`.
