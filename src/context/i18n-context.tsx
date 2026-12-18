import React, { createContext, useCallback, useContext, useState } from 'react';
import { Platform } from 'react-native';

export type AppLang = 'vi' | 'en';

const STORAGE_KEY = 'parkingo_mobile_lang';

const TRANSLATIONS = {
  vi: {
    tabHome: 'Trang chủ',
    tabMap: 'Bản đồ',
    tabNotifications: 'Thông báo',
    tabAccount: 'Cài đặt',

    hello: 'Xin chào!',
    guestName: 'Tài xế PARKINGO',
    heroBrand: 'PARKINGO · MIỄN PHÍ 100%',
    heroTagline: 'Tìm bãi giữ xe\ngần bạn nhất',
    heroAction: 'Mở bản đồ ngay',
    offlineBanner: 'Chế độ Demo Offline (chưa kết nối Backend API). Đang hiển thị dữ liệu mẫu.',
    guestBannerTitle: 'Tra cứu miễn phí không cần đăng nhập',
    guestBannerSub: 'Chỉ đường tới bãi xe gần nhất. Phí giữ xe sẽ do bên bãi thông báo trực tiếp.',
    login: 'Đăng nhập',
    register: 'Đăng ký',
    logout: 'Đăng xuất',

    searchPlaceholder: 'Tìm bãi gần bạn...',
    quickNearest: 'Bãi gần nhất',
    quickMotorbike: 'Xe máy',
    quickCar: 'Ô tô',
    nearbyLots: 'Bãi xe gần đây',
    seeAll: 'Xem tất cả',
    spotsLeft: 'chỗ trống',
    availableShort: 'Còn',
    motorbike: 'Xe máy',
    car: 'Ô tô',
    allTypes: 'Tất cả',
    within: '≤',
    gpsActive: 'GPS đang hoạt động',
    gpsSample: 'Dùng vị trí mẫu Quận 1',
    noLotsFound: 'Không tìm thấy bãi đỗ xe phù hợp.',
    mapTitle: 'Bản đồ bãi xe quanh bạn',

    lotDetailTitle: 'Chi tiết bãi giữ xe',
    operatingStatus: 'Đang mở cửa',
    updatedRealtime: 'Cập nhật chỗ trống realtime 5s',
    openHours: 'Giờ mở cửa',
    amenities: 'Tiện ích bãi xe',
    amenityCamera: 'Camera',
    amenitySecurity: 'Bảo vệ',
    amenityRestroom: 'Nhà vệ sinh',
    amenityEv: 'Sạc điện',
    directions: 'Chỉ đường tới bãi',
    directionsShort: 'Chỉ đường',
    freeNotice:
      'Ứng dụng hoàn toàn miễn phí. Bạn chỉ cần chạy tới bãi theo chỉ đường — phí giữ xe (nếu có) sẽ do nhân viên bãi báo trực tiếp tại chỗ.',
    selectSpotTitle: 'Trạng thái chỗ đỗ trực tiếp',
    simulated: 'Cập nhật bãi',

    notificationsTitle: 'Cập nhật bãi xe',
    today: 'Hôm nay',
    noNotifications: 'Chưa có thông báo mới. Bạn có thể tra cứu bãi trống ngay ở Bản đồ.',
    liveAlertsTitle: 'Tình trạng bãi xe quanh bạn',

    accountTitle: 'Cài đặt & Kết nối',
    languageTitle: 'Ngôn ngữ / Language',
    vietnamese: 'Tiếng Việt (Chính)',
    english: 'English',
    apiConfigTitle: 'Địa chỉ Backend API',
    saveApiUrl: 'Lưu địa chỉ API',
    apiStatusOffline: 'Đang dùng dữ liệu mô phỏng Offline',
    apiStatusOnline: 'Kết nối trực tiếp API',

    authModalTitle: 'Đăng nhập / Đăng ký',
    authLoginSub: 'Tùy chọn đăng nhập để nhận thông báo từ bãi xe.',
    authRegSub: 'Tạo tài khoản mới miễn phí.',
    fullName: 'Họ và tên',
    phone: 'Số điện thoại',
    password: 'Mật khẩu',
    registerNow: 'Đăng ký ngay',
    quickDemoAccounts: 'Tài khoản demo nhanh (Password123!):',
    roleCustomer: 'Người dùng',
    roleStaff: 'Nhân viên',
    roleOwner: 'Chủ bãi',
    roleAdmin: 'Admin',

    st_available: 'Trống',
    st_reserved: 'Giữ chỗ',
    st_occupied: 'Có xe',
    st_maintenance: 'Bảo trì',
    st_unknown: 'Mất tín hiệu',
    st_unregistered: 'Có xe vào',
  },
  en: {
    tabHome: 'Home',
    tabMap: 'Map',
    tabNotifications: 'Alerts',
    tabAccount: 'Settings',

    hello: 'Hello!',
    guestName: 'PARKINGO Driver',
    heroBrand: 'PARKINGO · 100% FREE',
    heroTagline: 'Find the nearest\nparking lot fast',
    heroAction: 'Open Map Now',
    offlineBanner: 'Offline Demo Mode (Backend API unreachable). Showing local sample data.',
    guestBannerTitle: 'Free lookup without sign-in',
    guestBannerSub: 'Get directions to the nearest lot. Parking fees are quoted directly on-site by the operator.',
    login: 'Sign In',
    register: 'Sign Up',
    logout: 'Sign Out',

    searchPlaceholder: 'Search nearby parking...',
    quickNearest: 'Nearest Lot',
    quickMotorbike: 'Motorbike',
    quickCar: 'Car',
    nearbyLots: 'Nearby Parking Lots',
    seeAll: 'See all',
    spotsLeft: 'spots free',
    availableShort: 'Free',
    motorbike: 'Motorbike',
    car: 'Car',
    allTypes: 'All',
    within: '≤',
    gpsActive: 'GPS active',
    gpsSample: 'Using District 1 sample location',
    noLotsFound: 'No matching parking lots found.',
    mapTitle: 'Parking Map Around You',

    lotDetailTitle: 'Parking Lot Details',
    operatingStatus: 'Open',
    updatedRealtime: 'Live IoT vacancy sync 5s',
    openHours: 'Hours',
    amenities: 'Facilities',
    amenityCamera: 'CCTV',
    amenitySecurity: 'Security',
    amenityRestroom: 'Restroom',
    amenityEv: 'EV Charge',
    directions: 'Get Directions',
    directionsShort: 'Directions',
    freeNotice:
      'Completely free lookup. Drive to the lot using directions — any parking fee is communicated directly on-site by the parking operator.',
    selectSpotTitle: 'Live Spot Status',
    simulated: 'Manual',

    notificationsTitle: 'Lot Updates',
    today: 'Today',
    noNotifications: 'No new alerts yet. Check the Map tab anytime for live parking spots.',
    liveAlertsTitle: 'Live Parking Updates Nearby',

    accountTitle: 'Settings & Connection',
    languageTitle: 'Language / Ngôn ngữ',
    vietnamese: 'Tiếng Việt (Primary)',
    english: 'English',
    apiConfigTitle: 'Backend API URL',
    saveApiUrl: 'Save API URL',
    apiStatusOffline: 'Running in Offline Demo Mode',
    apiStatusOnline: 'Connected to Live API',

    authModalTitle: 'Sign In / Sign Up',
    authLoginSub: 'Optional sign-in to receive lot notifications.',
    authRegSub: 'Create a free account.',
    fullName: 'Full Name',
    phone: 'Phone Number',
    password: 'Password',
    registerNow: 'Create Account',
    quickDemoAccounts: 'Quick Demo Accounts (Password123!):',
    roleCustomer: 'Driver',
    roleStaff: 'Staff',
    roleOwner: 'Owner',
    roleAdmin: 'Admin',

    st_available: 'Free',
    st_reserved: 'Held',
    st_occupied: 'Occupied',
    st_maintenance: 'Maintenance',
    st_unknown: 'Offline',
    st_unregistered: 'Occupied',
  },
} as const;

export type MobileTranslationKey = keyof typeof TRANSLATIONS.vi;

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  t: (key: MobileTranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  setLang: () => undefined,
  t: (k) => TRANSLATIONS.vi[k],
});

function getInitialLang(): AppLang {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
  }
  return 'vi';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(getInitialLang);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  const t = useCallback(
    (key: MobileTranslationKey) => TRANSLATIONS[lang][key] ?? TRANSLATIONS.vi[key],
    [lang]
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
