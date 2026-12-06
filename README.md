# ThucTap - Hệ thống quản lý tồn kho LAZTAR

Repo này chứa mã nguồn dự án mình tham gia trong đợt thực tập tốt nghiệp tại Công ty TNHH LAZTAR
(chương trình học việc PEEP, từ 15/09 đến 06/11/2026). Hệ thống dùng cho kho nông sản: quản lý hàng
theo lô, hạn sử dụng và từng ô kệ, xuất kho theo nguyên tắc hàng nào hết hạn trước thì xuất trước
(FEFO), mọi lần nhập, xuất, chuyển hàng đều được ghi lại trong sổ thẻ kho.

## Phần mình làm

Đây là dự án nhóm. Mình phụ trách một phần backend:

- thiết kế database ban đầu, cấu hình Docker và dữ liệu mẫu
- thiết kế phân quyền theo vai trò, gắn quyền cho các API danh mục
- API danh mục, quy đổi đơn vị tính, nhập kho, tồn đầu kỳ, cất hàng, điều chuyển
- API xuất kho theo FEFO, giữ chỗ tồn kho, cân thực tế, nhận hàng trả lại
- API báo cáo tồn kho, thẻ kho và ghi log các lời gọi API

Cuối đợt mình chạy thử toàn bộ luồng trên app rồi viết báo cáo lỗi giao diện gửi cho nhóm frontend.
Phần cất hàng, xuất kho, trả hàng mình làm bản đầu, sau đó cả nhóm cùng sửa và hoàn thiện. Frontend,
phần đăng nhập, kiểm kê và deploy là các bạn khác trong nhóm làm.

## Công nghệ

- Backend (`warehouse_be`): NestJS, Prisma, PostgreSQL, Swagger
- Frontend (`warehouse_fe`): Next.js, React

Thư mục `tham-dinh-ui-ux` là ảnh chụp màn hình lúc test giao diện.

## Chạy thử

Cách cài và chạy có trong README của `warehouse_be` và `warehouse_fe`. Nhớ copy `.env.example`
thành `.env` rồi điền thông tin database của bạn vào.
