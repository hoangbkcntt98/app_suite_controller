# Quiz Hub

Quiz Hub là app Next.js để tạo ngân hàng câu hỏi theo chủ đề, làm quiz và ôn bằng thẻ lật.

## Chạy bằng Docker

Từ thư mục chứa `docker-compose.yml`:

```sh
docker compose up -d --build quiz-hub
docker compose ps quiz-hub
```

App mặc định chạy tại `http://localhost:3012`. Đặt `DATABASE_URL` trong `quiz-hub/.env`
để dùng PostgreSQL; nếu bỏ trống, app dùng SQLite trong volume `quiz_hub_data`.
Ở chế độ phát triển, dùng Node.js 22.13+ rồi chạy `npm ci` và `npm run dev`
trong thư mục `quiz-hub`. Tệp SQLite cục bộ mặc định nằm trong `quiz-hub/data/`.

Nếu dùng proxy ở đường dẫn `/quiz-hub`, đặt `NEXT_PUBLIC_QUIZ_HUB_BASE_PATH=/quiz-hub`
trong `.env` ở thư mục gốc trước khi build lại app. Nginx cần chuyển tiếp nguyên
đường dẫn, kể cả `/quiz-hub` đầu tiên. Nếu dùng subdomain riêng, để base path trống.
Mẫu cấu hình HTTPS nằm tại `docker/nginx/quiz-hub.location.conf.example`. Route
kế thừa xác thực ở cấp `server`, xem `docker/nginx/app-suite-auth.server.conf.example`.
Chạy `nginx -t` trước khi tải lại cấu hình.

App dùng chung một ngân hàng và một danh sách ôn tập cho cả service; chưa có
tài khoản riêng. Nếu mở qua Nginx, bảo vệ **cả UI lẫn API** bằng xác thực của proxy
hoặc chỉ cho phép truy cập qua mạng riêng. Compose chỉ mở cổng trên loopback.

## PostgreSQL

Ví dụ cấu hình `quiz-hub/.env` (thay bằng thông tin kết nối riêng):

```dotenv
DATABASE_URL=postgresql://quiz_user:replace-me@postgres.example.com:5432/app_suite_db?schema=app_suite
```

App tạo các bảng `quiz_hub_*` trong schema đã chỉ định (`public` nếu không có `schema`).
Schema phải tồn tại và tài khoản kết nối cần quyền sử dụng schema và tạo bảng lần đầu.
Không dùng lại tên bảng của các app khác. Sau khi chỉnh `.env`, chạy
`docker compose up -d --force-recreate quiz-hub`. Nếu đã có dữ liệu SQLite, dữ liệu
vẫn ở volume cũ và **không tự chuyển** sang PostgreSQL. Sao lưu volume trước khi chuyển.

## Dùng app

1. Tạo chủ đề và thêm **Level/Cert** ngay dưới chủ đề, ví dụ JLPT → N1, N2, N3
   hoặc AWS → Cloud Practitioner, Solutions Architect – Professional. Khi tạo câu hỏi trong
   **Ngân hàng**, chọn một Level/Cert thuộc chủ đề đó. Câu cũ vẫn được giữ và có thể
   phân loại bằng **Gán Level/Cert**.
2. Chọn chủ đề, Level/Cert nếu muốn và tối đa 10 câu ngẫu nhiên mỗi lượt. Mỗi câu có từ 2 đến 10 phương án;
   loại `single` có đúng một đáp án, loại `multiple` có ít nhất hai.
3. Chọn đáp án rồi lật thẻ để xem kết quả và ghi chú. Câu nhiều đáp án chỉ được
   tính đúng khi chọn đủ và không chọn thừa. Những câu bỏ qua khi kết thúc được tính sai.
4. Đánh dấu bằng biểu tượng bookmark ở cả hai mặt thẻ. Đánh giá Easy/Medium/Hard
   ở mặt sau; thẻ đã lưu có thể lọc theo mức độ trong **Ôn tập**.

## Nhập JSON / CSV

Tải mẫu trong tab **Ngân hàng → Nhập từ tệp** hoặc xem `public/quiz-template.json`
và `public/quiz-template.csv`. Giới hạn 500 câu và 1 MB mỗi lần; nếu một dòng lỗi,
không có câu nào của lần nhập đó được lưu.

- **JSON:** Mảng câu hỏi (hoặc `{ "questions": [...] }`). Mỗi câu có `type`,
  `question`, `answers`, `topic` và `level` (tên Level/Cert). Mỗi đáp án có `text`, `correct`
  (boolean) và `note` tùy chọn.
- **CSV:** UTF-8, phân cách bằng dấu phẩy và có hàng tiêu đề. Dùng các cột `question`,
  `type`, `answer_1`, `answer_2`, `correct`, `topic`, `level` và các cột tùy chọn `answer_3`
  tới `answer_10`, `note_1` tới `note_10`. `correct` chứa số thứ tự bắt đầu từ 1,
  ví dụ `1` hoặc `1;3`. Đặt nội dung có dấu phẩy hay xuống dòng trong ngoặc kép.
- Câu không ghi `topic` dùng chủ đề mặc định trong form. Câu không ghi `level` cần
  chọn Level/Cert mặc định của đúng chủ đề. Chủ đề và Level/Cert mới ghi trong tệp
  được tạo tự động.

## Hỏi AI

Đặt các biến trong `quiz-hub/.env` như mẫu `quiz-hub/.env.example`:

- **9Router:** `NINE_ROUTER_API_BASE` (địa chỉ kết thúc bằng `/v1`), `NINE_ROUTER_MODEL`
  (mã model trên dashboard 9Router), `NINE_ROUTER_API_KEY` nếu endpoint yêu cầu khóa.
  Nếu 9Router chạy trên máy chủ Docker, có thể dùng
  `http://host.docker.internal:20128/v1`; 9Router phải lắng nghe trên địa chỉ máy chủ
  mà container truy cập được. `localhost` trong container không trỏ về máy chủ.
- **OpenAI:** `OPENAI_API_KEY` và `OPENAI_MODEL`.

Nếu cấu hình cả hai, có thể đổi nhà cung cấp ngay cạnh nút **Hỏi AI**. Đặt
`QUIZ_HUB_AI_PROVIDER=9router` hoặc `openai` để chọn mặc định. Nếu bỏ trống,
app ưu tiên OpenAI khi có cả hai. Chạy `docker compose up -d --force-recreate quiz-hub`
để áp dụng cấu hình.

Nút **Hỏi AI** gửi câu hỏi, chủ đề và các phương án đã đánh dấu đúng/sai đến nhà
cung cấp đã chọn; ghi chú không được gửi. Máy chủ lưu giải thích theo câu hỏi,
nhà cung cấp và model. Khóa API không đưa vào trình duyệt. Không gửi câu hỏi chứa
thông tin nhạy cảm.
