// Thông tin hiện ra sau khi quét mã vạch. Đang là dữ liệu mẫu: thay bằng thông tin thật.
window.GIFT_CONFIG = {
  sender: 'Ông già Noel',
  recipient: 'Người bạn thân',
  address: 'Giao tận tay, đêm Giáng sinh',
  date: '24.12.2026',
  type: 'Quà Giáng sinh · hàng dễ vỡ',
  orderCode: '8936012 251226 4',
  eta: 'Tối 24.12',

  // Email báo "đã gửi hàng" cho chủ trang: chưa bật.
  // Sau này điền thông tin EmailJS (serviceId, templateId, publicKey) rồi đặt enabled: true.
  notify: { enabled: false, serviceId: '', templateId: '', publicKey: '' }
};
