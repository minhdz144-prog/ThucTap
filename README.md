# Hệ thống Quản lý Tồn kho LAZTAR (LAZTAR Inventory System)

Mã nguồn dự án nhóm thực hiện trong chương trình học việc PEEP tại Công ty TNHH LAZTAR
(15/09/2026 – 06/11/2026). Hệ thống quản lý kho hàng nông sản theo SKU, lô, hạn sử dụng
và ô kệ; xuất kho theo nguyên tắc hết hạn trước xuất trước (FEFO); mọi biến động tồn kho
được ghi vào sổ thẻ kho chỉ ghi thêm.

Kho lưu trữ này là phụ lục của báo cáo thực tập tốt nghiệp của sinh viên Giang Văn Minh,
Khoa Công nghệ Thông tin, Trường Đại học Nguyễn Tất Thành.

## Phạm vi đóng góp

Đây là sản phẩm của cả nhóm dự án. Phần việc do sinh viên trực tiếp thực hiện nằm ở phía
máy chủ (`warehouse_be`) và được mô tả trong báo cáo (Mục 1.1.8, Mục 1.5 và Bảng 1.7):

- Lược đồ cơ sở dữ liệu ban đầu, môi trường Docker và dữ liệu khởi tạo.
- Thiết kế mô hình vai trò – quyền; chuyển các API danh mục sang cơ chế yêu cầu quyền.
- API danh mục và dịch vụ quy đổi đơn vị tính; nhập kho, tồn đầu kỳ, cất hàng, điều chuyển.
- API xuất kho theo FEFO, giữ chỗ tồn kho, cân thực tế; tiếp nhận hàng trả lại.
- API báo cáo tồn kho – thẻ kho và cơ chế ghi vết kiểm toán API.
- Kiểm thử thực địa toàn luồng và thẩm định giao diện người dùng.

Giao diện Frontend, phần cài đặt xác thực, phân hệ kiểm kê và việc triển khai Cloud do các
thành viên khác phụ trách. Phiên bản đầu của các chức năng cất hàng, xuất kho, trả hàng được
sinh viên cùng nhóm dự án hoàn thiện ở giai đoạn sau.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `warehouse_be/` | Backend: NestJS 11, Prisma ORM 6, PostgreSQL; tài liệu API bằng Swagger |
| `warehouse_fe/` | Frontend: Next.js 16, React 19 |

Hướng dẫn cài đặt và chạy thử nằm trong `warehouse_be/README.md` và `warehouse_fe/README.md`.
Tệp `.env.example` ở mỗi thư mục là cấu hình mẫu; kho lưu trữ không chứa tệp cấu hình có khóa bí mật.
