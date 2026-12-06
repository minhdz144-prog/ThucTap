# Stockflow Mini-WMS

Frontend quản lý kho được triển khai bằng **Next.js 16 App Router**, TypeScript và Tailwind CSS 4.

> Next.js sử dụng React làm rendering runtime. Vì vậy `react`, `react-dom`, JSX và các Client Component là thành phần bắt buộc của Next.js, không phải một ứng dụng React standalone riêng biệt.

## Kiến trúc Next.js

- `app/`: routing, layouts, metadata và các Server Component theo App Router.
- `features/`: các module nghiệp vụ nằm trực tiếp tại `dashboard`, `inbound`, `outbound`,
  `inventory`, `ledger`, `locations`, `master-data`, `suppliers`, `users`, `warehouse-workflows`;
  mỗi module giữ component, hook, service, schema và types riêng khi cần.
- `features/auth/`: đăng nhập, đăng xuất, session, kho làm việc và kiểm tra quyền hiển thị.
- `features/i18n/`: nội dung dịch đa ngôn ngữ.
- `components/ui/`: button, input, select, ngày giờ, checkbox, textarea, form field, card,
  dialog, dropdown, bảng và phân trang dùng chung.
- `components/common/`: tiêu đề trang, trạng thái rỗng, bộ lọc, trang danh sách, thẻ thống kê,
  badge trạng thái và hiển thị hạn dùng dùng chung.
- `components/layouts/`: shell, navigation, logo, menu tài khoản và bộ chọn kho.
- `hooks/`: hook shell và tìm kiếm/lọc/phân trang dùng chung.
- `constants/`: cấu hình ứng dụng và danh sách điều hướng.
- `types/`: contract chung cho API, auth, navigation, lựa chọn và kho.
- `lib/`: API client, xử lý lỗi và tiện ích dùng chung.
- `stores/`: trạng thái đăng nhập phía trình duyệt.
- `features/**/services/`: API nghiệp vụ sử dụng chung `lib/api-client.ts`; upload Cloudinary
  giữ client riêng để không gửi bearer token WMS sang dịch vụ ngoài.
- `tests/`: kiểm thử với Node test runner và TypeScript hiện có, không thêm framework.

Giữ cấu trúc ở gốc và alias `@/*`, không chuyển máy móc sang `src/`.

Không có Vite, `createRoot`, `BrowserRouter`, `src/main.tsx` hoặc routing React standalone.

## Chạy dự án

```bash
npm install
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) để đăng nhập. Frontend kết nối backend theo
`NEXT_PUBLIC_API_URL`; ví dụ backend local dùng `http://localhost:3069/api`.

## Ảnh SKU trên Cloudinary

Form tạo/cập nhật SKU tại `/admin/master-data` hỗ trợ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB,
upload trực tiếp từ trình duyệt lên Cloudinary và xem trước/gỡ liên kết ảnh. Backend chỉ nhận
`imageUrl` và kiểm tra dữ liệu ở DTO và service trước khi lưu.

Trong `.env.local`, đặt `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` và
`NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` (preset unsigned). Cloud name phải giống
`CLOUDINARY_CLOUD_NAME` của backend; không đặt API secret trong frontend. Build/restart sau khi
đổi cấu hình. Xem [hướng dẫn ảnh SKU](../warehouse_be/docs/SKU_IMAGES.md) về migration và preset.

## Kiểm tra và build

```bash
npm run lint
npm run type-check
npm test
npm run build
npm start
```

Nếu môi trường sandbox chặn cổng nội bộ của Turbopack, có thể kiểm tra production build bằng
`npm run build -- --webpack`, và chạy dev bằng `npm run dev -- --webpack`. Cấu hình build mặc
định, Next.js version và các dependency được giữ nguyên.

## Các route Mini-WMS

| Route                                                  | Chức năng                                     |
| ------------------------------------------------------ | --------------------------------------------- |
| `/` và `/auth/login`                                   | Đăng nhập bằng tài khoản do quản trị viên cấp |
| `/admin/dashboard`                                     | Tổng quan kho                                 |
| `/admin/inbound`                                       | Nhập hàng                                     |
| `/admin/inbound/receipts/:id?warehouseId=:warehouseId` | Chi tiết phiếu tiếp nhận hàng                 |
| `/admin/outbound`                                      | Xuất hàng                                     |
| `/admin/putaway`                                       | Cất hàng vào ô kệ                             |
| `/admin/transfer`                                      | Tạo yêu cầu điều chuyển nội bộ                |
| `/admin/inventory`                                     | Tồn kho                                       |
| `/admin/locations`                                     | Vị trí kho                                    |
| `/admin/ledger`                                        | Stock ledger                                  |
| `/admin/users`                                         | Người dùng và phân quyền                      |
| `/admin/permissions`                                   | Vai trò và quyền                              |
| `/admin/master-data`                                   | SKU, mã vạch, danh mục và đơn vị tính         |
| `/admin/suppliers`                                     | Nhà cung cấp và bảng giá nhập                 |
| `/admin/opening-stock`                                 | Xem trước và import tồn đầu kỳ từ Excel       |

Các route của giao diện cũ được giữ dưới dạng redirect về dashboard để không làm hỏng bookmark cũ.
Đăng nhập, làm mới phiên, hồ sơ, đăng xuất, nhập hàng, tồn đầu kỳ, master data, nhà cung cấp,
người dùng, phân quyền và vị trí kho sử dụng backend API. Các màn hình xuất hàng, tồn kho,
ledger, danh sách/thống kê cất hàng và điều chuyển cùng một số số liệu dashboard vẫn dùng mock data hiện có. Form cất hàng và tạo yêu cầu điều chuyển gọi API thực tế; tạo yêu cầu điều chuyển chưa thực hiện bước xác nhận chuyển tồn.

## Server Component và Client Component

Trong App Router, page và layout là Server Component mặc định. Chỉ các phần cần tương tác như bộ lọc, dialog, điều hướng responsive, đăng nhập và phân quyền mới dùng `'use client'`. Đây là mô hình chuẩn của Next.js, không phải dấu hiệu dự án vẫn chạy như một React SPA.
