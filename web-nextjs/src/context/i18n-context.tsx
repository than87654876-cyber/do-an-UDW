'use client';

import React, { createContext, useCallback, useContext, useSyncExternalStore } from 'react';

export type Lang = 'vi' | 'en';

export const WEB_TRANSLATIONS = {
  vi: {
    brandSub: 'Tìm bãi giữ xe miễn phí & IoT Realtime',
    navHome: 'Trang chủ',
    navMap: 'Bản đồ bãi xe',
    navPortal: 'Quản lý bãi & IoT',
    login: 'Đăng nhập',
    logout: 'Đăng xuất',

    // Public Hero & Trust
    heroBadge: '100% Miễn phí · Không đặt cọc · Không QR phức tạp',
    heroTitle: 'Tìm bãi giữ xe gần nhất & xem chỗ trống trực tiếp',
    heroSubtitle:
      'Tra cứu miễn phí bãi giữ xe gần vị trí của bạn, cập nhật chỗ trống realtime từ cảm biến IoT ESP32 và chỉ đường tới bãi ngay lập tức. Phí gửi xe (nếu có) sẽ do nhân viên tại bãi thông báo trực tiếp.',
    ctaFindMap: 'Tìm bãi giữ xe gần nhất',
    ctaOpenPortal: 'Cổng Chủ bãi / Admin',
    trustFreeTitle: 'Tra cứu miễn phí 100%',
    trustFreeDesc: 'Không thanh toán online, không đặt cọc, không cần quét mã QR.',
    trustRealtimeTitle: 'Chỗ trống IoT Realtime',
    trustRealtimeDesc: 'Hiển thị số chỗ xe máy & ô tô còn trống theo thời gian thực.',
    trustDirectionsTitle: 'Chỉ đường thẳng tới bãi',
    trustDirectionsDesc: 'Định vị GPS / nhập địa chỉ và dẫn đường bằng Google Maps.',

    // Map & Filters
    filtersTitle: 'Bộ lọc tìm bãi',
    useMyGps: 'Lấy vị trí hiện tại (GPS)',
    locatingGps: 'Đang định vị GPS...',
    gpsActiveNote: 'Đang dùng vị trí GPS của bạn',
    geocodeHint: 'Hoặc nhập địa điểm (VD: Cầu Giấy, Hà Nội)',
    geocodePlaceholder: 'Nhập tên đường, quận, thành phố...',
    goBtn: 'Đi tới',
    searchLotLabel: 'Tìm theo tên bãi, địa chỉ',
    searchPlaceholder: 'Tìm bãi xe, địa chỉ...',
    vehicleTypeLabel: 'Loại xe',
    allTypes: 'Tất cả',
    motorbike: 'Xe máy',
    car: 'Ô tô',
    radiusLabel: 'Khoảng cách',
    within: 'Trong bán kính',
    onlyAvailable: 'Chỉ hiện bãi còn chỗ',
    includeOsm: 'Hiển thị bãi đỗ thực tế (OpenStreetMap)',
    sseConnected: 'Realtime SSE đang kết nối',
    sseReconnecting: 'Đang đồng bộ realtime',
    nearbyListTitle: 'Danh sách bãi xe gần bạn',
    sortedNearest: 'Sắp xếp từ gần nhất đến xa nhất',
    noLotsFound: 'Không tìm thấy bãi xe phù hợp trong bán kính đã chọn.',
    partnerBadge: 'PARKINGO IoT Realtime',
    osmBadge: 'OpenStreetMap',
    osmNote: 'Bãi công cộng trên OpenStreetMap (chưa gắn cảm biến IoT)',
    spotsLeft: 'chỗ trống',
    availableShort: 'Còn',
    viewDetail: 'Xem chi tiết',
    directions: 'Chỉ đường',
    feeOnSiteNotice:
      'Ứng dụng hoàn toàn miễn phí. Phí giữ xe (nếu có) sẽ do nhân viên bãi báo trực tiếp khi bạn tới gửi.',

    // Lot Detail
    backToMap: 'Quay lại bản đồ',
    openHours: 'Giờ mở cửa',
    contactPhone: 'Liên hệ bãi',
    slotMapHeading: 'Sơ đồ chỗ đỗ trực tiếp theo khu vực',
    totalSpots: 'Tổng sức chứa',
    occupiedShort: 'Đang có xe',
    updatedRealtime: 'Tự động cập nhật realtime 5s / SSE',
    simulatedLabel: 'Cập nhật bãi',

    // Freshness
    freshFresh: 'Mới cập nhật',
    freshAging: 'Cần lưu ý',
    freshStale: 'Dữ liệu cũ — cần xác nhận',
    freshUnknown: 'Chưa có tín hiệu',

    // Slot & Lot Status
    st_available: 'Trống',
    st_occupied: 'Có xe',
    st_reserved: 'Giữ chỗ',
    st_maintenance: 'Bảo trì',
    st_unknown: 'Mất tín hiệu',
    st_unregistered: 'Có xe vào',
    st_pending: 'Chờ duyệt',
    st_approved: 'Đã duyệt',
    st_rejected: 'Từ chối',
    st_suspended: 'Tạm ngưng',

    // Portal
    portalLoginTitle: 'Cổng Chủ bãi / Quản trị IoT',
    portalLoginSub: 'Đăng nhập để đăng ký bãi giữ xe, duyệt hồ sơ và theo dõi chỗ trống realtime.',
    emailLabel: 'Email',
    passwordLabel: 'Mật khẩu',
    quickDemoTitle: 'Tài khoản mẫu (mật khẩu Password123!):',
    menuOverview: 'Tổng quan bãi xe',
    menuLots: 'Quản lý bãi & chỗ đỗ',
    menuSlotMap: 'Sơ đồ ô đỗ',
    menuIot: 'Giám sát IoT ESP32',
    menuAdmin: 'Admin & Phân quyền',
    refresh: 'Làm mới',

    kpiTotalLots: 'Tổng số bãi',
    kpiAvailableSlots: 'Chỗ đang trống',
    kpiOccupiedSlots: 'Chỗ đang có xe',
    kpiIotOnline: 'Cảm biến Online',
    occupancyTitle: 'Tỷ lệ lấp đầy toàn hệ thống',
    laneEntry: 'Lối vào bãi',

    // Lots management
    registerNewLotBtn: '+ Đăng ký bãi giữ xe mới',
    lotCodeLabel: 'Mã bãi',
    lotNameLabel: 'Tên bãi xe',
    addressLabel: 'Địa chỉ',
    phoneLabel: 'SĐT liên hệ bãi',
    latLabel: 'Vĩ độ (Lat)',
    lngLabel: 'Kinh độ (Lng)',
    motoCapLabel: 'Số chỗ xe máy',
    carCapLabel: 'Số chỗ ô tô',
    openTimeLabel: 'Giờ mở cửa',
    closeTimeLabel: 'Giờ đóng cửa',
    submitBtn: 'Lưu thông tin',
    cancelBtn: 'Hủy',
    editLotBtn: 'Sửa thông tin bãi',
    addZoneTitle: 'Thêm khu vực mới',
    addSlotTitle: 'Thêm ô đỗ',
    zoneNameLabel: 'Tên khu',
    zoneFloorLabel: 'Tầng / Vị trí',
    slotCodeLabel: 'Mã ô đỗ',
    lotApprovalTitle: 'Danh sách duyệt bãi đỗ xe (Admin)',
    approveBtn: 'Duyệt bãi',
    rejectBtn: 'Từ chối',
    suspendBtn: 'Tạm ngưng',
    rbacTitle: 'Phân quyền người dùng (RBAC)',
    auditTitle: 'Nhật ký hoạt động (Audit Log)',

    // IoT
    iotSweepBtn: 'Quét Heartbeat Offline',
    iotSimTitle: 'Mô phỏng gửi tín hiệu cảm biến ESP32',
    iotSimSend: 'Gửi tín hiệu thử',
    iotLogsTitle: 'Nhật ký đo cảm biến gần đây',
    status: 'Trạng thái',
    action: 'Thao tác',
    noPermission: 'Bạn không có quyền truy cập mục này.',
  },
  en: {
    brandSub: 'Free Nearest Parking Finder & IoT Realtime',
    navHome: 'Home',
    navMap: 'Parking Map',
    navPortal: 'Lot & IoT Portal',
    login: 'Sign in',
    logout: 'Sign out',

    heroBadge: '100% Free · No online payment · No QR required',
    heroTitle: 'Find the nearest parking lot with live availability',
    heroSubtitle:
      'Search nearby parking spots for free, view live motorbike and car vacancies from ESP32 IoT sensors, and open directions immediately. Any parking fee is quoted directly on-site by the lot operator.',
    ctaFindMap: 'Find Nearest Parking',
    ctaOpenPortal: 'Owner / Admin Portal',
    trustFreeTitle: '100% Free Lookup',
    trustFreeDesc: 'Zero online payments, zero deposits, zero QR hassle.',
    trustRealtimeTitle: 'Realtime IoT Vacancy',
    trustRealtimeDesc: 'Live motorbike and car availability updated continuously.',
    trustDirectionsTitle: 'One-Click Directions',
    trustDirectionsDesc: 'Browser GPS or address search with Google Maps navigation.',

    filtersTitle: 'Search Filters',
    useMyGps: 'Use current GPS location',
    locatingGps: 'Locating GPS...',
    gpsActiveNote: 'Using your live GPS coordinates',
    geocodeHint: 'Or enter a location (e.g. Ben Thanh, District 1)',
    geocodePlaceholder: 'Street, district, city...',
    goBtn: 'Go',
    searchLotLabel: 'Search by lot name or address',
    searchPlaceholder: 'Search lot name, address...',
    vehicleTypeLabel: 'Vehicle type',
    allTypes: 'All',
    motorbike: 'Motorbike',
    car: 'Car',
    radiusLabel: 'Radius',
    within: 'Within',
    onlyAvailable: 'Only show lots with free spots',
    includeOsm: 'Show community lots (OpenStreetMap)',
    sseConnected: 'Realtime SSE connected',
    sseReconnecting: 'Syncing realtime',
    nearbyListTitle: 'Nearest Parking Lots',
    sortedNearest: 'Sorted from nearest to farthest',
    noLotsFound: 'No matching parking lots found within this radius.',
    partnerBadge: 'PARKINGO IoT Realtime',
    osmBadge: 'OpenStreetMap',
    osmNote: 'Community lot on OpenStreetMap (no IoT sensors attached)',
    spotsLeft: 'spots free',
    availableShort: 'Free',
    viewDetail: 'Details',
    directions: 'Directions',
    feeOnSiteNotice:
      'Completely free lookup. Any parking fee is communicated directly on-site by the parking lot operator.',

    backToMap: 'Back to map',
    openHours: 'Opening hours',
    contactPhone: 'Lot phone',
    slotMapHeading: 'Live slot status by zone',
    totalSpots: 'Total capacity',
    occupiedShort: 'Occupied',
    updatedRealtime: 'Auto-refreshes realtime via SSE / 5s',
    simulatedLabel: 'Manual status',

    freshFresh: 'Live',
    freshAging: 'Aging',
    freshStale: 'Stale — verify on arrival',
    freshUnknown: 'No signal',

    st_available: 'Free',
    st_occupied: 'Occupied',
    st_reserved: 'Held',
    st_maintenance: 'Maintenance',
    st_unknown: 'Offline',
    st_unregistered: 'Car detected',
    st_pending: 'Pending',
    st_approved: 'Approved',
    st_rejected: 'Rejected',
    st_suspended: 'Suspended',

    portalLoginTitle: 'Lot Owner / IoT Admin Portal',
    portalLoginSub: 'Sign in to register parking lots, approve listings, and monitor live vacancy.',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    quickDemoTitle: 'Demo accounts (password Password123!):',
    menuOverview: 'Overview',
    menuLots: 'Lots & Capacity',
    menuSlotMap: 'Slot Map',
    menuIot: 'IoT ESP32 Monitor',
    menuAdmin: 'Admin & RBAC',
    refresh: 'Refresh',

    kpiTotalLots: 'Total Lots',
    kpiAvailableSlots: 'Free Slots',
    kpiOccupiedSlots: 'Occupied Slots',
    kpiIotOnline: 'Online Sensors',
    occupancyTitle: 'System Occupancy Rate',
    laneEntry: 'Lot Entry Lane',

    registerNewLotBtn: '+ Register New Parking Lot',
    lotCodeLabel: 'Lot code',
    lotNameLabel: 'Lot name',
    addressLabel: 'Address',
    phoneLabel: 'Contact phone',
    latLabel: 'Latitude',
    lngLabel: 'Longitude',
    motoCapLabel: 'Motorbike capacity',
    carCapLabel: 'Car capacity',
    openTimeLabel: 'Open time',
    closeTimeLabel: 'Close time',
    submitBtn: 'Save',
    cancelBtn: 'Cancel',
    editLotBtn: 'Edit lot details',
    addZoneTitle: 'Add zone',
    addSlotTitle: 'Add slot',
    zoneNameLabel: 'Zone name',
    zoneFloorLabel: 'Floor / Area',
    slotCodeLabel: 'Slot code',
    lotApprovalTitle: 'Admin Lot Approval Queue',
    approveBtn: 'Approve',
    rejectBtn: 'Reject',
    suspendBtn: 'Suspend',
    rbacTitle: 'User Roles (RBAC)',
    auditTitle: 'Audit Logs',

    iotSweepBtn: 'Run Heartbeat Sweep',
    iotSimTitle: 'Simulate ESP32 Sensor Telemetry',
    iotSimSend: 'Send Test Reading',
    iotLogsTitle: 'Recent Sensor Logs',
    status: 'Status',
    action: 'Action',
    noPermission: 'You do not have permission to view this section.',
  },
} as const;

export type WebTranslationKey = keyof typeof WEB_TRANSLATIONS.vi;

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: WebTranslationKey) => string;
}

const LANG_STORAGE_KEY = 'parkingo_nextjs_lang';

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  setLang: () => undefined,
  t: (key) => WEB_TRANSLATIONS.vi[key],
});

const LANG_EVENT = 'parkingo-lang-change';

function subscribeLang(callback: () => void): () => void {
  window.addEventListener('storage', callback);
  window.addEventListener(LANG_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(LANG_EVENT, callback);
  };
}

function getClientLang(): Lang {
  return window.localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'vi';
}

function getServerLang(): Lang {
  return 'vi';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribeLang, getClientLang, getServerLang);

  const setLang = useCallback((next: Lang) => {
    window.localStorage.setItem(LANG_STORAGE_KEY, next);
    window.dispatchEvent(new Event(LANG_EVENT));
  }, []);

  const t = useCallback(
    (key: WebTranslationKey) => WEB_TRANSLATIONS[lang][key] || WEB_TRANSLATIONS.vi[key],
    [lang]
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
