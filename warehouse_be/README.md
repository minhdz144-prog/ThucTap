# warehouse_be

Backend API viết bằng **NestJS 11** + **Prisma 6** + **PostgreSQL**, xác thực bằng **JWT**, upload ảnh lên **Cloudinary**, tài liệu API bằng **Swagger**.

---

## 1. Yêu cầu

| Công cụ  | Phiên bản khuyến nghị                                    |
| ---------- | ------------------------------------------------------------ |
| Node.js    | >= 20                                                        |
| npm        | >= 10                                                        |
| PostgreSQL | >= 14 (local hoặc[Neon](https://neon.tech))                  |
| Cloudinary | Tài khoản miễn phí (chỉ cần khi dùng API upload file) |

---

## 2. Cài đặt

### Bước 1 – Cài dependencies

```bash
cd warehouse_be
npm install
```

> Lệnh `npm install` sẽ tự chạy `prisma generate` (script `postinstall`) để sinh Prisma Client.

### Bước 2 – Tạo file môi trường

```bash
cp .env.example .env
```

Mở `.env` và điền giá trị thật. Các biến chính:

| Biến                                                                            | Bắt buộc | Mô tả                                          |
| -------------------------------------------------------------------------------- | :--------: | ------------------------------------------------ |
| `PORT`                                                                         |            | Cổng chạy server (mặc định`3069`)         |
| `NODE_ENV`                                                                     |            | `development` / `production`                 |
| `DATABASE_URL`                                                                 |     ✅     | Chuỗi kết nối PostgreSQL                      |
| `SEED_ADMIN_PASSWORD`                                                          |     ✅     | Mật khẩu admin khi seed (tối thiểu 12 ký tự) |
| `ACCESS_TOKEN_SECRET`                                                          |     ✅     | Secret ký access token                          |
| `ACCESS_TOKEN_EXPIRES_IN`                                                      |     ✅     | Thời hạn access token, vd`1d`                |
| `REFRESH_TOKEN_SECRET`                                                         |     ✅     | Secret ký refresh token (khác access)          |
| `REFRESH_TOKEN_EXPIRES_IN`                                                     |     ✅     | Thời hạn refresh token, vd`7d`               |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`   |    ✅*    | Cấu hình Cloudinary (*cần cho module`file`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CLIENT_URI_CALLBACK` |            | Google OAuth – chưa dùng                      |

Tạo secret ngẫu nhiên:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

> ⚠️ Không commit file `.env`, không để secret thật trong `.env.example`.

### Bước 3 – Khởi tạo database local bằng Docker

```bash
docker compose up -d postgres
npx prisma migrate deploy
npx prisma db seed
```

PostgreSQL Docker được publish tại `localhost:5433` để không xung đột với PostgreSQL cài trực tiếp
trên máy. Seed có tính lặp lại an toàn và tạo/cập nhật tài khoản mặc định `admin@freshlink.com` với
toàn bộ quyền đang có trong permission catalog.

### Kiểm tra và bổ sung permission trên database đang sử dụng

```bash
npm run seed:permissions:check
npm run seed:permissions
```

Lệnh kiểm tra chỉ đọc, trả mã lỗi nếu thiếu quyền, metadata không khớp, có quyền bị vô hiệu hóa
hoặc `ADMIN` chưa đủ quyền. Lệnh seed riêng đồng bộ catalog với code và bổ sung quyền thiếu cho
`ADMIN`, sử dụng audit actor `SYSTEM` và một transaction. Có thể chạy lại mà không tạo bản ghi
trùng hoặc cập nhật bản ghi đã đúng. Lệnh không seed dữ liệu kho, đổi mật khẩu, gán role cho user,
xóa quyền tùy chỉnh hoặc thay đổi quyền của role khác. Quyền/role bị vô hiệu hóa vẫn giữ nguyên;
quản trị viên xem xét kích hoạt riêng nếu cần. Database cần được migrate và khởi tạo role `ADMIN`
trước khi chạy. Lệnh này chỉ cần `DATABASE_URL`, không cần `SEED_ADMIN_PASSWORD`.

Catalog hiện có 44 quyền, bao gồm `OUTBOUND.RETURN`, `STOCK.ADJUST` và `REPORT.READ` cho các
luồng trả hàng, kiểm kê và báo cáo. Với role khác `ADMIN`, cấp quyền qua màn hình quản lý vai trò
theo trách nhiệm đã duyệt, sau đó tải lại thông tin tài khoản hoặc đăng nhập lại ở frontend.

---

## 3. Chạy dự án

### Constant dùng chung trong backend

Các mã nghiệp vụ, enum, regex và giới hạn dùng chung được export từ `src/common/constant/index.ts`.
Import từ thư mục này, ví dụ:

```ts
import { STATUS, LOCATION_PURPOSE, PERMISSION, PAGINATION } from '../../../common/constant';
```

Các nhóm gồm trạng thái; kho/vị trí; loại chứng từ và biến động tồn; trả hàng/thiếu hàng;
cảnh báo hạn dùng; mã quyền/vai trò và chính sách bảo mật; barcode/UoM; giới hạn validation,
phân trang và Excel; cấu hình API/Swagger; các cấu trúc `include`/`select` của Prisma.
Mỗi workflow vẫn chỉ chấp nhận tập trạng thái riêng trong DTO và kiểm tra chuyển trạng thái;
không dùng toàn bộ `STATUS` để nới rộng validation. Ví dụ dữ liệu Swagger, dữ liệu minh họa
trong seed và phép toán thông thường có thể giữ inline. Không chỉnh migration đã áp dụng để refactor constant.

`app.constant.ts` chứa cấu hình môi trường và được import trực tiếp khi cần; barrel constant
không tự nạp file `.env`. Test `constant-usage.spec.ts` kiểm tra enum/mã nghiệp vụ không bị khai báo
lại trong source. Upload ảnh dùng `secure_url` do Cloudinary trả về, tránh cố định tên tài khoản trong URL.

Các lệnh `start`, `start:dev` và `start:debug` tự sinh lại Prisma Client trước khi
biên dịch để đồng bộ với schema hiện tại sau khi đổi nhánh hoặc pull code.
Nếu code mới có migration, chạy `npx prisma migrate deploy` trước khi khởi động.

```bash
# Development (tự reload khi sửa code)
npm run start:dev

# Debug
npm run start:debug

# Production
npm run build
npm run start:prod
```

Sau khi chạy:

- API base URL: `http://localhost:3069/api`
- Swagger docs: `http://localhost:3069/api-docs`
- Health check: `GET http://localhost:3069/api/health`

---

## 4. Xác thực

Mọi route mặc định được bảo vệ bởi `ProtectGuard` (JWT). Route có decorator `@Public()` thì không cần token.

1. Gọi `POST /api/auth/login` để lấy token.
2. Gửi kèm header: `Authorization: Bearer <access_token>`.
3. Trên Swagger: bấm **Authorize** và dán access token.

---

## 5. Danh sách API

| Method | Endpoint                       | Public | Mô tả                     |
| ------ | ------------------------------ | :----: | --------------------------- |
| GET    | `/api/health`                |   ✅   | Kiểm tra server            |
| POST   | `/api/auth/login`            |   ✅   | Đăng nhập                |
| POST   | `/api/users`                 |        | Tạo user                   |
| GET    | `/api/users`                 |        | Danh sách user             |
| GET    | `/api/users/:id`             |        | Chi tiết user              |
| PATCH  | `/api/users/:id`             |        | Cập nhật user             |
| DELETE | `/api/users/:id`             |        | Xóa user                   |
| POST   | `/api/file/upload`           |        | Upload ảnh lên Cloudinary |
| DELETE | `/api/file/images/:publicId` |        | Xóa ảnh trên Cloudinary  |

Chi tiết request/response xem tại Swagger.

---

## 6. Cấu trúc thư mục

```
warehouse_be/
├── prisma/
│   └── schema.prisma          # Định nghĩa model database
├── src/
│   ├── main.ts                # Entry point (local + Vercel handler)
│   ├── app.module.ts          # Root module
│   ├── common/
│   │   ├── cloudinary/        # Khởi tạo Cloudinary
│   │   ├── constant/          # Đọc biến môi trường
│   │   ├── decorators/        # @Public()
│   │   ├── helpers/           # Response helper
│   │   └── protect/           # JWT guard + strategy
│   └── modules/
│       ├── modules-api/       # auth, user, file, health
│       └── modules-system/    # prisma, token, config
├── test/                      # E2E test
├── airbnb_db.sql              # Script SQL tạo bảng
├── .env.example               # Mẫu biến môi trường
└── vercel.json                # Cấu hình deploy Vercel
```

---

## 7. Scripts khác

```bash
npm run lint       # ESLint, chỉ kiểm tra
npm run lint:fix   # ESLint + tự fix
npm run typecheck  # Prisma generate + TypeScript type check
npm run format     # Prettier
npm run test       # Unit test
npm run test:e2e   # E2E test
npm run test:cov   # Test coverage
```

---

## 8. Deploy lên Vercel

1. Push code lên GitHub và import project trên Vercel.
2. Khai báo các biến môi trường (như `.env`) trong **Project Settings → Environment Variables**.
3. Vercel dùng `vercel.json` để build `src/main.ts` bằng `@vercel/node`.

---

## 9. Lỗi thường gặp

| Lỗi                                      | Cách xử lý                                                      |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `@prisma/client did not initialize yet` | Chạy`npx prisma generate`                                       |
| `Can't reach database server`           | Kiểm tra`DATABASE_URL`; với Neon cần `?sslmode=require`     |
| `The table public.users does not exist` | Chưa khởi tạo DB → xem Bước 3                                |
| `401 Unauthorized`                      | Thiếu/sai header`Authorization: Bearer <token>`                 |
| Upload file lỗi                          | Kiểm tra 3 biến`CLOUDINARY_*`                                  |
| `EADDRINUSE :3069`                      | Đổi`PORT` trong `.env` hoặc tắt process đang chiếm cổng |
