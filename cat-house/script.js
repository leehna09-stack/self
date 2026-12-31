// ===== 변수 (맨 위에서 먼저 만들기) =====

// 수정 중인 일정들의 번호표 (비어 있으면 새 일정 추가 중, 같은 기간·장소를 함께 가는 사람은 한꺼번에 수정)
let editingIds = [];

// 상세창에 열려 있는 날짜
let currentDetailDate = "";

// 지금 달력에서 보고 있는 장소 ("송정지구", "산본집", "제주도")
let viewPlace = "산본집";

// 장소 탭을 이 사용자가 지금 있는 곳으로 자동으로 맞출지 (탭을 직접 고르거나 알림으로 열면 false)
let placeAuto = true;
// 서버에서 일정을 처음 받았는지 (처음 받았을 때 한 번만 탭을 다시 맞춤)
let schedulesLoadedOnce = false;

// 지금 보고 있는 달 (처음에는 오늘이 속한 달)
let viewYear = new Date().getFullYear();
let viewMonth = new Date().getMonth(); // 0=1월, 1=2월, ... 11=12월

// 가족 이름 목록
const people = ["엄마", "아빠", "한나", "한비"];

// 각 사람의 평소 위치 (일정이 없는 날의 기본값, 일정 입력·사진·한줄평은 산본집/제주도만)
const defaultPlaces = {
  "엄마": "제주도",
  "아빠": "제주도",
  "한나": "송정지구",
  "한비": "산본집"
};

// 일정을 담아둘 배열 (인터넷 저장소에서 받아와서 채워져요)
const schedules = [];

// 보고 있는 달의 사진들 ("2026-10-05" → [{ id, image, by, savedAt }, ...] 오래된 것이 앞)
let photos = {};

// 하루(장소별)에 남길 수 있는 사진 수, 그리고 직전에 그린 사진 수 (늘었는지 확인용)
const MAX_PHOTOS = 5;
let photoBusy = false; // 사진을 올리는 중인지
let lastPhotoCount = 0;
const MAX_VIDEOS = 2;      // 날짜·장소마다 영상 최대 개수
const MAX_VIDEO_SEC = 10;  // 영상 한 개의 최대 길이(초)
let dayVideos = [];        // 상세창에 열린 날짜의 영상들
let videosLoaded = false;
let videoObserver = null;
let photoBusyText = "";    // 올리는 중 안내 글(사진·영상 공통)
let photoBusyPct = null;   // 진행률 0~100 (null이면 끝을 알 수 없어서 계속 움직이는 막대)
let photoBusyHint = "";    // 막대 아래 작은 안내

// 보고 있는 달의 날씨·한줄평 ("2026-10-05" → { weather, note, noteBy ... })
let days = {};

// 날씨 종류 (저장은 key로, 화면에는 icon)
const weatherList = [
  { key: "sun", icon: "☀️", label: "맑음" },
  { key: "cloud", icon: "⛅", label: "구름" },
  { key: "overcast", icon: "☁️", label: "흐림" },
  { key: "rain", icon: "🌧️", label: "비" },
  { key: "typhoon", icon: "🌀", label: "태풍" }
];

// 송정 탭·산본 날씨·한줄평 태그는 Firestore 규칙(cat-house-push/firestore.rules)을 게시한 뒤에만 저장돼요.
// 규칙을 게시했으면 true로 바꿔서 켜기 (false인 동안은 화면에 나오지 않음)
const RULES_READY = true;

// 장소별 저장 위치: 사진·영상 칸 이름(영상 칸 이름 = 달력 표시용 영상 개수 필드), 날씨 필드(송정은 날씨 없음)
const PLACE_DATA = {
  "산본집": { photos: "photos", videos: "videos", weather: RULES_READY ? "weatherHome" : "" },
  "제주도": { photos: "jejuPhotos", videos: "jejuVideos", weather: "weather" },
  "송정지구": { photos: "songPhotos", videos: "songVideos", weather: "" }
};

// 한줄평에 태그할 수 있는 사람 / 지금 고른 태그
const TAG_PEOPLE = ["한나", "한비", "엄마"];
// 글 안의 @이름 찾기 (나눌 때 / 모두 찾을 때)
const TAG_SPLIT = new RegExp("(@(?:" + TAG_PEOPLE.join("|") + "))");
const TAG_FIND = new RegExp("@(" + TAG_PEOPLE.join("|") + ")", "g");

// 상세창에 열린 날짜의 한줄평들 / 수정 중인 한줄평 번호표 / 하루 최대 개수
let notes = [];
let editingNoteId = "";
const MAX_NOTES = 10;

// 새 소식(다른 사람이 올린 사진·한줄평) 기록과, 어디까지 확인했는지 저장하는 이름표
let activity = [];
const SEEN_KEY = "catHouseSeen";
let seenFallback = Date.now();
const READ_KEY = "catHouseRead";
const NOTIF_KEEP_MS = 14 * 24 * 60 * 60 * 1000;  // 새 소식은 2주 동안 목록에 남김
let readFallback = {};

// 지금 쓰는 사람 이름 (이 폰에 저장해 둠)
const USER_KEY = "catHouseUser";

// 인터넷 저장소에 연결됐는지
let cloudConnected = false;

// 가족 코드를 이 폰에 저장해 두는 이름표
const CODE_KEY = "catHouseFamilyCode";

// ===== 날짜/위치 계산 =====

// 연, 월, 일 숫자를 "2026-10-05" 같은 글자로 바꿔주는 함수
function makeDateString(year, month, day) {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return year + "-" + m + "-" + d;
}

// 어떤 날짜에 그 사람이 어디 있는지 알려주는 함수
function getPlace(person, date, list) {
  const src = list || schedules;
  for (let i = 0; i < src.length; i++) {
    const s = src[i];
    if (s.person === person && date >= s.startDate && date <= s.endDate) {
      return s.place;
    }
  }
  return defaultPlaces[person];
}

// 그 날짜에 그 사람에게 적용되는 일정 (겹치면 getPlace와 같은 규칙으로 맨 앞 하나, 없으면 null)
function scheduleOn(person, date, list) {
  const src = list || schedules;
  for (let i = 0; i < src.length; i++) {
    const s = src[i];
    if (s.person === person && date >= s.startDate && date <= s.endDate) {
      return s;
    }
  }
  return null;
}

// 하루 안에 그 사람이 있는 장소들, 오전 → 오후 순서
// 가는 날: [이동 전 장소, 가는 곳] / 오는 날: [있던 곳, 이동 후 장소] / 그 밖의 날: [그날 장소]
// (일정에 저장된 날짜만으로 계산해서, 이미 저장된 일정에도 그대로 적용됨)
function getPlaces(person, date, list) {
  const s = scheduleOn(person, date, list);
  const cur = getPlace(person, date, list);
  const out = [];
  if (s !== null && s.startDate === date) {
    const before = getPlace(person, shiftDate(date, -1), list);
    if (before !== cur) {
      out.push(before);
    }
  }
  out.push(cur);
  if (s !== null && s.endDate === date) {
    const after = getPlace(person, shiftDate(date, 1), list);
    if (after !== cur && out.indexOf(after) < 0) {
      out.push(after);
    }
  }
  return out;
}

// 그 사람이 지금 있는 장소 (이동하는 날은 낮 12시 전이면 이동 전 장소, 이후면 이동 후 장소)
function currentPlaceOf(person) {
  const parts = getPlaces(person, todayString());
  return new Date().getHours() < 12 ? parts[0] : parts[parts.length - 1];
}

// 장소 탭을 지금 사용자가 있는 곳으로 맞춤 (바뀌었으면 true, 직접 고른 뒤에는 건드리지 않음)
function applyMyPlaceTab() {
  if (!placeAuto || getUser() === "") {
    return false;
  }
  const here = currentPlaceOf(getUser());
  if (here === viewPlace) {
    return false;
  }
  viewPlace = here;
  return true;
}

// 특정 날짜에 산본집에 사람이 있는지 (오전이나 오후에 잠깐이라도 있으면 true)
function hasPersonAtHome(dateString, list) {
  for (let i = 0; i < people.length; i++) {
    if (getPlaces(people[i], dateString, list).indexOf("산본집") >= 0) {
      return true;
    }
  }
  return false;
}

// 그 날짜가 빈집 며칠째인지 (사람이 있는 날이면 0)
function getEmptyDays(dateString) {
  let count = 0;
  let current = new Date(dateString);

  // 하루씩 거슬러 올라가며 빈집인 날을 센다 (최대 60일까지만 확인)
  for (let i = 0; i < 60; i++) {
    const str = makeDateString(current.getFullYear(), current.getMonth(), current.getDate());
    if (hasPersonAtHome(str)) {
      break;
    }
    count = count + 1;
    current.setDate(current.getDate() - 1);
  }
  return count;
}

// 번호표(id)로 일정 하나 찾기
function findSchedule(id) {
  for (let i = 0; i < schedules.length; i++) {
    if (schedules[i].id === id) {
      return schedules[i];
    }
  }
  return null;
}

// ===== 가족 코드 / 인터넷 저장소 연결 =====

// 이 폰에 저장된 가족 코드 꺼내기
function getSavedCode() {
  try {
    return localStorage.getItem(CODE_KEY) || "";
  } catch (e) {
    return "";
  }
}

// 이 폰에 저장된 사용자 이름 꺼내기
function getUser() {
  try {
    const name = localStorage.getItem(USER_KEY) || "";
    return people.indexOf(name) >= 0 ? name : "";
  } catch (e) {
    return "";
  }
}

// 하단에 현재 사용자 표시
function updateUserInfo() {
  const name = getUser();
  document.getElementById("userInfo").textContent = name === "" ? "" : "👤 " + name;
}

// ===== 관리 메뉴 (한나만) =====

const ADMIN_USER = "한나";

// 관리 메뉴 열기
function openAdmin() {
  // 백업은 한나로 접속했을 때만 보임 (사용자·가족 코드 바꾸기는 모두에게 보임)
  document.getElementById("backupSection").hidden = (getUser() !== ADMIN_USER);
  document.getElementById("noticeSection").hidden = (getUser() !== ADMIN_USER);
  document.getElementById("birthdaySection").hidden = (getUser() !== ADMIN_USER);
  updateBirthdayToggle();
  updateNoticeCount();
  document.getElementById("adminModal").classList.add("hidden");
  document.getElementById("adminModal").classList.remove("hidden");
}

// 관리에서 사용자 바꾸기 / 가족 코드 바꾸기
function adminChangeUser() {
  closeAdmin();
  openUserModal();
}

function adminChangeCode() {
  closeAdmin();
  openCodeModal();
}

// 관리 메뉴 닫기
function closeAdmin() {
  document.getElementById("adminModal").classList.add("hidden");
}

// ===== 공지 올리기 (한나만) =====

let noticeLastSent = 0;

// 글자 수 표시
function updateNoticeCount() {
  const n = document.getElementById("noticeInput").value.length;
  document.getElementById("noticeStatus").textContent = n + " / 100";
}

// 공지를 보냄 → 가족 모두의 🔔 알림(과 푸시 알림)으로 전달
function sendNotice() {
  if (getUser() !== ADMIN_USER) {
    return;
  }
  const input = document.getElementById("noticeInput");
  const status = document.getElementById("noticeStatus");
  const text = input.value.trim().slice(0, 100);
  if (text === "") {
    status.textContent = "공지 내용을 적어 주세요 (최대 100자)";
    return;
  }
  if (!cloudConnected) {
    status.textContent = "아직 연결 중이에요. 잠시 후 다시 눌러 주세요.";
    return;
  }
  if (Date.now() - noticeLastSent < 10000) {
    status.textContent = "방금 보냈어요. 잠시 후 다시 보내 주세요.";
    return;
  }
  if (!confirm("가족 모두에게 이 공지를 보낼까요?\n\n" + text)) {
    return;
  }

  const btn = document.getElementById("noticeSendBtn");
  btn.disabled = true;
  status.textContent = "보내는 중이에요…";
  window.cloud.postNotice(text, ADMIN_USER).then(function () {
    noticeLastSent = Date.now();
    input.value = "";
    status.textContent = "✅ 공지를 보냈어요. 가족 모두의 알림으로 전달돼요.";
  }).catch(function (err) {
    console.log("공지 보내기 실패", err);
    status.textContent = "⚠ 보내지 못했어요. 인터넷 연결을 확인해 주세요." +
      (err && err.code ? " (" + err.code + ")" : "");
  }).then(function () {
    btn.disabled = false;
  });
}

// 모든 데이터를 파일 하나로 내려받기
function downloadBackup() {
  if (getUser() !== ADMIN_USER) {
    return;
  }
  if (!cloudConnected) {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const btn = document.getElementById("backupBtn");
  const status = document.getElementById("backupStatus");
  btn.disabled = true;
  status.textContent = "데이터를 모으는 중이에요… 잠시만 기다려 주세요";

  window.cloud.exportAll().then(function (data) {
    const counts = [];
    Object.keys(data).forEach(function (name) {
      counts.push(name + " " + data[name].length + "개");
    });
    const backup = {
      app: "cat-house",
      exportedAt: new Date().toISOString(),
      exportedBy: ADMIN_USER,
      data: data
    };
    const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date();
    const stamp = today.getFullYear() + "-" +
      String(today.getMonth() + 1).padStart(2, "0") + "-" +
      String(today.getDate()).padStart(2, "0");
    a.href = url;
    a.download = "cat-house-backup-" + stamp + ".json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
    status.textContent = "✅ 내려받기 시작했어요 (" + counts.join(", ") + ")";
  }).catch(function (err) {
    console.log("백업 실패", err);
    status.textContent = "⚠ 백업하지 못했어요. 인터넷 연결을 확인해 주세요." +
      (err && err.code ? " (" + err.code + ")" : "");
  }).then(function () {
    btn.disabled = false;
  });
}

// 사용자 선택창 열기
function openUserModal() {
  // 아직 사용자를 안 골랐으면 닫기 버튼을 숨김
  document.getElementById("userCloseBtn").style.display = getUser() === "" ? "none" : "";
  document.getElementById("userModal").classList.remove("hidden");
}

// 사용자 선택창 닫기 (이미 골랐을 때만)
function closeUserModal() {
  if (getUser() === "") {
    return;
  }
  document.getElementById("userModal").classList.add("hidden");
}

// 사용자 선택
function chooseUser(name) {
  try {
    localStorage.setItem(USER_KEY, name);
  } catch (e) {
    alert("이 브라우저에서는 저장할 수 없어요. 시크릿 모드가 아닌지 확인해 주세요.");
    return;
  }
  document.getElementById("userModal").classList.add("hidden");
  updateUserInfo();
  updateBell();
  refreshPush();
  drawBirthday();
  placeAuto = true;
  if (applyMyPlaceTab()) {
    drawCalendar();
    watchMonthPhotos();
  }
}

// 사용자를 아직 안 골랐으면 선택창을 띄움
function ensureUser() {
  updateUserInfo();
  if (getUser() === "") {
    openUserModal();
  }
}

// 가족 코드 입력창 열기
function openCodeModal() {
  document.getElementById("familyCodeInput").value = "";
  // 저장된 코드가 없으면 닫기 버튼을 숨김 (코드 없이는 못 쓰니까)
  document.getElementById("codeCloseBtn").style.display =
    getSavedCode() === "" ? "none" : "";
  document.getElementById("codeModal").classList.remove("hidden");
  document.getElementById("familyCodeInput").focus();
}

// 가족 코드 입력창 닫기 (저장된 코드가 있을 때만)
function closeCodeModal() {
  if (getSavedCode() === "") {
    return;
  }
  document.getElementById("codeModal").classList.add("hidden");
}

// "입장하기" 버튼: 코드를 검사하고 저장한 뒤 연결
function saveCode() {
  const code = document.getElementById("familyCodeInput").value.trim();

  if (!/^[A-Za-z0-9_-]{20,}$/.test(code)) {
    alert("가족 코드는 영문·숫자로 20글자 이상이에요. 공백이나 특수문자가 없는지 확인해 주세요.");
    return;
  }

  try {
    localStorage.setItem(CODE_KEY, code);
  } catch (e) {
    alert("이 브라우저에서는 코드를 저장할 수 없어요. 시크릿 모드가 아닌지 확인해 주세요.");
    return;
  }

  document.getElementById("codeModal").classList.add("hidden");
  connectCloud(code);
  ensureUser();
}

// 인터넷 저장소에 연결
function connectCloud(code) {
  window.cloud.start(code, onCloudData, onCloudStatus);
  cloudConnected = true;
  watchedMonthKey = "";
  watchMonthPhotos();
  activity = [];
  window.cloud.watchActivity(Math.max(getSeen(), Date.now() - NOTIF_KEEP_MS), onActivityData);
  window.cloud.watchBirthday(onBirthdaySetting);
  refreshPush();
  openFromLink();
}

// ===== 앱을 닫아도 오는 푸시 알림 (기본으로 켜짐) =====

let pushArmed = false;

// 푸시 알림을 자동으로 켬
// - 이미 허용한 기기: 접속할 때마다 알림 주소와 사용자 이름을 최신으로 맞춤
// - 처음인 기기: 브라우저가 화면을 누를 때만 허용창을 띄우게 해서, 처음 한 번 화면을 누르면 허용창을 띄움
// - 차단한 기기: 아무것도 안 함 (브라우저 사이트 설정에서 알림을 허용으로 바꾸면 켜짐)
function refreshPush() {
  const user = getUser();
  if (!window.cloud || !window.cloud.push || !window.cloud.push.ready()) {
    return;
  }
  if (user === "" || !cloudConnected) {
    return;
  }

  if (Notification.permission === "granted") {
    window.cloud.push.register(user, false).catch(function (err) {
      console.log("푸시 주소 갱신 실패", err);
    });
    return;
  }

  if (Notification.permission === "default" && !pushArmed) {
    pushArmed = true;
    const ask = function () {
      document.removeEventListener("pointerup", ask, true);
      document.removeEventListener("keydown", ask, true);
      pushArmed = false;
      const who = getUser();
      if (who === "" || !cloudConnected) {
        return;
      }
      window.cloud.push.register(who, true).catch(function (err) {
        console.log("푸시 켜기 실패", err);
      });
    };
    document.addEventListener("pointerup", ask, true);
    document.addEventListener("keydown", ask, true);
  }
}

// ===== 앱 설치 안내 =====

let installPrompt = null;

// 이미 앱으로 열었는지 (홈 화면 앱이면 설치 버튼이 필요 없음)
function isStandalone() {
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
    window.navigator.standalone === true;
}

// 서비스 워커는 앱 설치 조건이라 알림을 켜기 전에도 미리 등록
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("firebase-messaging-sw.js").catch(function (err) {
      console.log("서비스 워커 등록 실패", err);
    });
  });
}

// 크롬이 설치 창을 띄울 수 있다고 알려 주면 보관해 둠 (버튼은 항상 보이고, 누를 때 사용)
window.addEventListener("beforeinstallprompt", function (e) {
  e.preventDefault();
  installPrompt = e;
});

// 설치가 끝나면 설치 창은 다시 쓸 수 없음
window.addEventListener("appinstalled", function () {
  installPrompt = null;
});

// 앱 재설치 버튼: 설치 창을 띄울 수 있으면 바로 띄우고, 아니면 재설치 방법을 안내
// (웹에서는 설치된 앱을 직접 지울 수 없어서, 이미 설치된 상태면 먼저 삭제하도록 안내)
function installApp() {
  if (installPrompt) {
    const e = installPrompt;
    installPrompt = null;
    e.prompt();
    return;
  }
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
    alert("아이폰은 사파리로 이 페이지를 연 뒤\n공유 버튼(네모에 화살표) → '홈 화면에 추가'를 눌러 주세요.\n(새 아이콘으로 바꾸려면 기존 앱을 먼저 지워 주세요)");
  } else if (isStandalone()) {
    alert("지금 설치된 앱으로 열려 있어요.\n새로 받으려면 홈 화면의 앱을 길게 눌러 삭제(제거)한 뒤,\n크롬에서 이 주소를 열고 '앱 설치'를 다시 눌러 주세요.");
  } else {
    alert("크롬 오른쪽 위 점 세 개(⋮) 메뉴에서\n'앱 설치' 또는 '홈 화면에 추가'를 눌러 주세요.\n(이미 설치되어 있으면 먼저 홈 화면의 앱을 삭제해 주세요)");
  }
}

// 알림을 눌러서 앱이 열렸으면 그 소식으로 이동 (주소에 date·place가 들어 있음)
function openFromLink() {
  let params;
  try {
    params = new URLSearchParams(location.search);
  } catch (e) {
    return;
  }
  const date = params.get("date");
  const place = params.get("place");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !PLACE_DATA[place]) {
    return;
  }
  history.replaceState(null, "", location.pathname);
  gotoActivity({
    id: params.get("id") || "",
    at: Date.now(),
    date: date,
    place: place,
    type: ["photo", "video"].indexOf(params.get("type")) >= 0 ? params.get("type") : "note"
  });
}

// ===== 종 알림 (다른 사람이 올린 사진·한줄평) =====

// 마지막으로 새 소식을 확인한 시각 (처음이면 지금부터 셈)
function getSeen() {
  try {
    const saved = Number(localStorage.getItem(SEEN_KEY));
    if (saved > 0) {
      return saved;
    }
    localStorage.setItem(SEEN_KEY, String(seenFallback));
  } catch (e) {
    // 저장소를 못 쓰면 이번 접속 동안만 기억
  }
  return seenFallback;
}

// 눌러서 확인한 소식 목록 { 소식 id: 올라온 시각 }
function getReadMap() {
  try {
    const saved = JSON.parse(localStorage.getItem(READ_KEY));
    if (saved && typeof saved === "object") {
      return saved;
    }
  } catch (e) {
    // 저장소를 못 쓰면 이번 접속 동안만 기억
  }
  return readFallback;
}

// 소식들을 확인한 것으로 저장 (오래된 기록은 정리)
function markRead(items) {
  const map = getReadMap();
  const limit = Date.now() - NOTIF_KEEP_MS;
  const next = {};
  Object.keys(map).forEach(function (id) {
    if (map[id] > limit) {
      next[id] = map[id];
    }
  });
  items.forEach(function (a) {
    if (a.id) {
      next[a.id] = a.at;
    }
  });
  readFallback = next;
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(next));
  } catch (e) {
    // 저장소를 못 쓰면 이번 접속 동안만 기억
  }
}

// 아직 누르지 않은 새 소식 (내가 올린 건 제외, 최신이 위)
function getUnseen() {
  const seen = getSeen();
  const user = getUser();
  const readMap = getReadMap();
  const list = [];
  for (let i = 0; i < activity.length; i++) {
    const a = activity[i];
    if (a.at > seen && a.by !== user && !readMap[a.id]) {
      list.push(a);
    }
  }
  list.sort(function (x, y) {
    return y.at - x.at;
  });
  return list;
}

// 새 소식 기록이 도착하면 실행
function onActivityData(list) {
  activity = list;
  updateBell();
}

// 종 아이콘의 숫자 표시
function updateBell() {
  const count = getUnseen().length;
  const badge = document.getElementById("bellBadge");
  badge.hidden = (count === 0);
  badge.textContent = count > 9 ? "9+" : String(count);
  const bell = document.getElementById("bellBtn");
  bell.setAttribute("aria-label", count === 0 ? "새 소식" : "새 소식 " + count + "개");
  // 안 읽은 소식이 있으면 종이 살짝 흔들림
  bell.classList.toggle("has-news", count > 0);
}

// 종을 누르면 아직 안 누른 새 소식 목록을 보여줌 (소식을 눌러야 확인한 것으로 처리)
function openNotif() {
  drawNotifList();
  document.getElementById("notifModal").classList.remove("hidden");
  document.querySelector("#notifModal .modal-title .round-btn").focus();
}

// 새 소식 목록 그리기
function drawNotifList() {
  const list = document.getElementById("notifList");
  list.innerHTML = "";

  const unseen = getUnseen();
  if (unseen.length === 0) {
    const li = document.createElement("li");
    li.className = "note-empty";
    li.textContent = "새 소식이 없어요";
    list.appendChild(li);
  }

  for (let i = 0; i < unseen.length; i++) {
    const a = unseen[i];
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    if (a.type === "notice") {
      btn.textContent = "📢 공지 · " + a.text;
      btn.className = "notice-item";
    } else {
      btn.textContent = a.tags && a.tags.length
        ? a.by + " 님이 " + a.tags.join(", ") + " 님을 태그했어요 💬 (" + a.place + " " + a.date + ")"
        : a.by + " 님이 " + a.place + " " + a.date +
        (a.type === "photo" ? " 사진을 올렸어요 📷" : a.type === "video" ? " 영상을 올렸어요 🎬" : " 한줄평을 남겼어요 💬");
    }
    btn.onclick = function () {
      gotoActivity(a);
    };
    li.appendChild(btn);
    list.appendChild(li);
  }

  document.getElementById("notifReadAllBtn").hidden = (unseen.length === 0);
}

// 지금 보이는 새 소식을 모두 읽은 것으로 처리 (창은 열어 둠)
function readAllNotif() {
  markRead(getUnseen());
  updateBell();
  drawNotifList();
}

// 📢 공지사항: 지금까지의 관리자 공지를 최근 순으로 보여줌
function openNoticeList() {
  const list = document.getElementById("noticeList");
  list.innerHTML = "";
  const msg = function (text) {
    const li = document.createElement("li");
    li.className = "note-empty";
    li.textContent = text;
    list.appendChild(li);
  };
  document.getElementById("noticeListModal").classList.remove("hidden");
  if (!cloudConnected) {
    msg("아직 가족 코드로 연결되지 않았어요.");
    return;
  }
  msg("불러오는 중이에요…");
  window.cloud.getNotices().then(function (items) {
    list.innerHTML = "";
    if (items.length === 0) {
      msg("아직 공지가 없어요");
    }
    items.forEach(function (n) {
      const d = new Date(n.at);
      const li = document.createElement("li");
      const when = document.createElement("small");
      when.textContent = d.getFullYear() + "." + (d.getMonth() + 1) + "." + d.getDate();
      const text = document.createElement("div");
      text.textContent = n.text;
      li.appendChild(when);
      li.appendChild(text);
      list.appendChild(li);
    });
  }).catch(function (err) {
    console.log("공지 불러오기 실패", err);
    list.innerHTML = "";
    msg("불러오지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

function closeNoticeList() {
  document.getElementById("noticeListModal").classList.add("hidden");
}

// 새 소식창 닫기
function closeNotif() {
  document.getElementById("notifModal").classList.add("hidden");
}

// 알림으로 열었을 때 가장 최근 한줄평을 눈에 띄게 보여줄지
let highlightNewNote = false;

// 새 소식을 누르면 그 소식만 확인 처리하고, 그 장소의 그 달 그 날짜를 열어 해당 소식이 있는 칸으로 이동
function gotoActivity(a) {
  // 공지는 이동할 곳이 없어서, 읽음으로만 처리하고 알림창에 남아 다른 소식도 이어서 볼 수 있게 함
  if (a.type === "notice") {
    markRead([a]);
    updateBell();
    drawNotifList();
    return;
  }
  highlightNewNote = (a.type === "note");
  markRead([a]);
  updateBell();
  closeNotif();
  viewPlace = a.place;
  placeAuto = false;
  viewYear = Number(a.date.slice(0, 4));
  viewMonth = Number(a.date.slice(5, 7)) - 1;
  drawCalendar();
  watchMonthPhotos();
  openDetail(a.date);
  // 사진 소식이면 사진 칸으로, 한줄평 소식이면 한줄평 칸으로 바로 내려가서 보여줌
  const target = document.getElementById(a.type === "note" ? "noteSection" : "photoSectionTitle");
  target.scrollIntoView({ block: "start" });
}

// 지금 보고 있는 장소의 사진 저장 위치 (산본집과 제주도 사진은 따로 저장)
function photoCollection() {
  return PLACE_DATA[viewPlace].photos;
}

// 지금 보고 있는 달의 사진을 받아오기 시작
// 지금 받고 있는 달·장소 표시 / 사진·한줄평을 서버에서 처음 받아왔는지
let watchedMonthKey = "";
let photosLoaded = false;
let notesLoaded = false;

function watchMonthPhotos() {
  if (!cloudConnected) {
    return;
  }
  // 같은 달·같은 장소를 다시 불러올 때는 보던 데이터를 비우지 않음 (빈 화면이 깜빡이지 않게)
  const key = photoCollection() + viewYear + "-" + viewMonth;
  if (key !== watchedMonthKey) {
    photos = {};
    days = {};
    photosLoaded = false;
    watchedMonthKey = key;
  }
  const start = makeDateString(viewYear, viewMonth, 1);
  const end = makeDateString(viewYear, viewMonth, 31);
  window.cloud.watchPhotos(photoCollection(), start, end, onPhotoData);
  window.cloud.watchDays(start, end, onDayData);
}

// 사진이 도착하거나 바뀌면 실행
function onPhotoData(map) {
  photos = map;
  photosLoaded = true;
  drawCalendar();
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    drawDetailPhoto();
  }
}

// 날씨·한줄평이 도착하거나 바뀌면 실행
function onDayData(map) {
  days = map;
  drawCalendar();
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    drawDetailWeather();
    drawDetailPhoto();
    buildNotes();
    drawDetailNotes();
  }
}

// 저장소에서 일정이 도착하면 실행 (처음 + 누군가 바꿀 때마다)
function onCloudData(list) {
  hideSplash();
  // 같은 사람 일정이 겹치면 시작일이 더 늦은 일정이 우선
  list.sort(function (a, b) {
    if (a.startDate < b.startDate) return 1;
    if (a.startDate > b.startDate) return -1;
    return 0;
  });

  schedules.length = 0;
  for (let i = 0; i < list.length; i++) {
    schedules.push(list[i]);
  }

  // 처음 일정을 받았을 때 한 번: 이 사용자가 지금 있는 곳의 탭으로 (사진·영상도 그 장소 것을 받음)
  if (!schedulesLoadedOnce) {
    schedulesLoadedOnce = true;
    if (applyMyPlaceTab()) {
      watchMonthPhotos();
    }
  }

  drawCalendar();

  // 가족 위치창·일정 입력창이 열려 있으면 내용도 새로고침
  if (!document.getElementById("locModal").classList.contains("hidden")) {
    renderLoc();
  }
  if (!document.getElementById("formModal").classList.contains("hidden")) {
    updateSaveBar();
    drawHistory(document.getElementById("formHistory"));
  }

  // 날짜 상세창이 열려 있으면 내용도 새로고침
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    openDetail(currentDetailDate, true);
  }
}

// ===== 생일 축하 배너 =====
// 생일 날짜에 접속하면 화면 맨 위에 축하 글이 뜸 (year를 빼면 매년, 넣으면 그 해만)
// self = 생일인 사람 본인에게 팝업으로 보이는 글, others = 나머지 가족에게 상단 배너로 보이는 글
const BIRTHDAYS = [
  {
    name: "한비", year: 2026, month: 11, day: 13,
    self: { title: "소중한 내 동생 한비야 💛 생일 축하해!", text: "소중한 너의 20대를 뜻깊은 하루하루로 채워가길 바래." },
    others: { title: "오늘은 한비의 생일이에요!", text: "한비에게 축하 인사를 전해 주세요 🎉" }
  },
  {
    name: "신년", month: 1, day: 1, everyone: true, always: true,
    icon: "🌅", btn: "2027 화이팅 🥳🎉", skip: true, pop: ["🎊", "🌅", "🎉"],
    self: { title: "엄마 아빠 그리고 한비, 새해 복 많이 받으세요 🎍", text: "올해도 우리 가족 모두 건강하고, 웃는 날이 가득하길 바라요." }
  },
  // ===== 2027년 공휴일 (dates = 쉬는 날 전부, 대체공휴일 포함) =====
  { name: "설날", dates: ["2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09"], everyone: true, always: true, skip: true,
    icon: "🧧", pop: ["🧧", "🍲", "🧧"], btn: "복 많이 받으세요 🧧",
    self: { title: "설날, 새해 복 많이 받으세요 🧧", text: "따뜻한 세배와 맛있는 떡국으로 시작하는 한 해가 되길 바라요." } },
  { name: "삼일절", dates: ["2027-03-01"], everyone: true, always: true, skip: true,
    icon: "🇰🇷", pop: ["🇰🇷", "🇰🇷", "🇰🇷"], btn: "기억할게요 🇰🇷",
    self: { title: "삼일절, 그날의 만세를 기억해요", text: "1919년 3월 1일, 나라를 되찾으려 외치던 마음을 떠올려 보는 하루예요." } },
  { name: "어린이날", dates: ["2027-05-05"], everyone: true, always: true, skip: true,
    icon: "🎈", pop: ["🎈", "🎠", "🎈"], btn: "신난다 🎈",
    self: { title: "오늘은 어린이날! 마음만은 영원한 어린이 🎈", text: "엄마 아빠 한비 한나, 오늘은 다 같이 동심으로 돌아가 신나게 놀아요." } },
  { name: "부처님오신날", dates: ["2027-05-13"], everyone: true, always: true, skip: true,
    icon: "🪷", pop: ["🪷", "🏮", "🪷"], btn: "감사합니다 🙏",
    self: { title: "부처님오신날, 마음 편안한 하루 되세요 🪷", text: "연등처럼 따뜻한 마음이 우리 가족에게 가득하길 바라요." } },
  { name: "현충일", dates: ["2027-06-06"], everyone: true, always: true, skip: true,
    icon: "🇰🇷", pop: ["🌹", "🇰🇷", "🌹"], btn: "감사한 마음으로 🙏",
    self: { title: "오늘은 현충일이에요", text: "나라를 지켜 주신 분들께 감사하며, 오전 10시에 1분간 묵념해요." } },
  { name: "광복절", dates: ["2027-08-15", "2027-08-16"], everyone: true, always: true, skip: true,
    icon: "🇰🇷", pop: ["🎆", "🇰🇷", "🎆"], btn: "대한민국 만세 🇰🇷",
    self: { title: "광복절, 되찾은 빛을 기억해요", text: "오늘은 태극기를 달고, 우리나라의 소중함을 떠올려 봐요." } },
  { name: "추석", dates: ["2027-09-14", "2027-09-15", "2027-09-16"], everyone: true, always: true, skip: true,
    icon: "🌕", pop: ["🥮", "🌕", "🍂"], btn: "한가위 보내요 🌕",
    self: { title: "풍성한 한가위 보내세요 🌕", text: "보름달처럼 둥글고 넉넉한 마음으로, 가족 모두 송편 나눠 먹어요." } },
  { name: "개천절", dates: ["2027-10-03", "2027-10-04"], everyone: true, always: true, skip: true,
    icon: "🏔️", pop: ["🌅", "🏔️", "🌅"], btn: "뜻깊게 보낼게요 🌅",
    self: { title: "개천절, 나라가 열린 날이에요", text: "하늘이 열린 뜻깊은 날, 우리 가족도 의미 있는 하루 보내요." } },
  { name: "한글날", dates: ["2027-10-09", "2027-10-11"], everyone: true, always: true, skip: true,
    icon: "📜", pop: ["✍️", "📜", "💛"], btn: "한 줄 남길게요 ✍️",
    self: { title: "한글날, 고운 우리말 한마디 💛", text: "오늘은 가족에게 따뜻한 말 한 줄 남겨 보는 건 어때요?" } },
  { name: "성탄절", dates: ["2027-12-25", "2027-12-27"], everyone: true, always: true, skip: true,
    icon: "🎄", pop: ["🎅", "🎄", "🎁"], btn: "메리 크리스마스 🎅",
    self: { title: "메리 크리스마스! 🎄", text: "산타가 우리 가족 모두에게 따뜻한 선물을 두고 갔길 바라요." } }
];
const BIRTHDAY_CLOSED_KEY = "catHouseBirthdayClosed";    // 상단 배너를 ✕로 닫은 날
const BIRTHDAY_SEEN_KEY = "catHouseBirthdayPopupSeen";   // 팝업에서 "고마워"를 누른 날
const BIRTHDAY_SETTING_KEY = "catHouseBirthdaySetting";  // 한나가 정한 켜짐/꺼짐을 이 폰에 기억해 둠

// 켜짐/꺼짐 설정 (한나가 관리에서 바꿈, 가족 모두에게 같이 적용). 설정이 없으면 켜짐
// resetAt: 켜거나 끌 때마다 바뀌는 값. 바뀌면 이 폰의 "닫음·고마워" 기록이 무효가 되어 팝업이 다시 뜸
let birthdaySetting = { on: true, resetAt: 0 };
try {
  const saved = JSON.parse(localStorage.getItem(BIRTHDAY_SETTING_KEY));
  if (saved && typeof saved.on === "boolean") {
    birthdaySetting = { on: saved.on, resetAt: Number(saved.resetAt) || 0 };
  }
} catch (e) {
  // 저장소를 못 쓰면 기본값(켜짐)
}

function readFlag(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch (e) {
    return "";
  }
}

function writeFlag(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    // 저장하지 못하면 이번 접속 동안만 닫힘
  }
}

// 오늘이 생일인 사람 (없으면 null)
function birthdayToday() {
  const t = todayString();
  for (let i = 0; i < BIRTHDAYS.length; i++) {
    const b = BIRTHDAYS[i];
    if (b.dates) {
      if (b.dates.indexOf(t) >= 0) {
        return b;
      }
      continue;
    }
    if (Number(t.slice(5, 7)) === b.month && Number(t.slice(8, 10)) === b.day &&
        (b.year === undefined || Number(t.slice(0, 4)) === b.year)) {
      return b;
    }
  }
  return null;
}

function birthdayKey(b) {
  return todayString() + b.name + ":" + birthdaySetting.resetAt;
}

// 서버에서 설정이 오면 실행 (data가 null이면 설정 없음 = 켜짐)
function onBirthdaySetting(data) {
  birthdaySetting = { on: !data || data.on !== false, resetAt: data ? Number(data.resetAt) || 0 : 0 };
  writeFlag(BIRTHDAY_SETTING_KEY, JSON.stringify(birthdaySetting));
  drawBirthday();
  updateBirthdayToggle();
}

// 오늘 생일이고 켜져 있을 때 보여줌
// 생일인 본인: 처음엔 팝업, "고마워"를 누른 뒤에는 상단 배너 / 나머지 가족: 상단 배너
function drawBirthday() {
  const banner = document.getElementById("birthdayBanner");
  const modal = document.getElementById("birthdayModal");
  banner.hidden = true;
  modal.classList.add("hidden");
  const b = birthdayToday();
  // 생일은 관리 스위치를 따르고, 신년(always)은 항상 보임. 사용자 선택 창과 겹치지 않게 사용자를 고른 뒤에만
  if (b === null || (!birthdaySetting.on && !b.always) || (b.everyone && getUser() === "")) {
    return;
  }
  const key = birthdayKey(b);
  const mine = (b.everyone || getUser() === b.name);
  document.getElementById("birthdaySkipBtn").hidden = !b.skip;
  document.getElementById("birthdayPopBtn").textContent = b.btn || "고마워 💛";
  document.getElementById("birthdayIcon").textContent = b.icon || "🎂";
  const pop = b.pop || ["🎈", "🎂", "🎉"];
  document.querySelectorAll("#birthdayPopIcons span").forEach(function (s, i) {
    s.textContent = pop[i];
  });
  if (mine && readFlag(BIRTHDAY_SEEN_KEY) !== key) {
    document.getElementById("birthdayModalTitle").textContent = b.self.title;
    document.getElementById("birthdayModalMsg").textContent = b.self.text;
    modal.classList.remove("hidden");
    document.querySelector("#birthdayModal .birthday-pop-btn").focus();
    fitBirthdayTitles();
    return;
  }
  if (readFlag(BIRTHDAY_CLOSED_KEY) === key) {
    return;
  }
  const msg = mine ? b.self : b.others;
  document.getElementById("birthdayTitle").textContent = msg.title;
  document.getElementById("birthdayMsg").textContent = msg.text;
  banner.hidden = false;
  fitBirthdayTitles();
}

// 배너/팝업 제목을 한 줄에 맞춤 (넘치면 글자 크기를 줄임)
function fitBirthdayTitles() {
  ["birthdayTitle", "birthdayModalTitle"].forEach(function (id) {
    const el = document.getElementById(id);
    el.style.fontSize = "";
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth + 1 && size > 10) {
      size -= 0.5;
      el.style.fontSize = size + "px";
    }
  });
}
window.addEventListener("resize", fitBirthdayTitles);
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(fitBirthdayTitles);
}

// 팝업의 "고마워": 팝업은 이 폰에서 다시 안 뜨고, 상단 배너로 이어짐
function thanksBirthday() {
  const b = birthdayToday();
  if (b !== null) {
    writeFlag(BIRTHDAY_SEEN_KEY, birthdayKey(b));
  }
  drawBirthday();
}

// 팝업의 "더 이상 보지 않기": 팝업도 배너도 오늘은 이 폰에서 다시 안 뜸
function skipBirthday() {
  const b = birthdayToday();
  if (b !== null) {
    writeFlag(BIRTHDAY_SEEN_KEY, birthdayKey(b));
    writeFlag(BIRTHDAY_CLOSED_KEY, birthdayKey(b));
  }
  drawBirthday();
}

// 배너의 ✕: 오늘은 다시 안 보이게 (이 폰에서만)
function closeBirthday() {
  const b = birthdayToday();
  if (b !== null) {
    writeFlag(BIRTHDAY_CLOSED_KEY, birthdayKey(b));
  }
  document.getElementById("birthdayBanner").hidden = true;
}

// 관리 메뉴의 스위치 모양을 지금 설정에 맞춤
function updateBirthdayToggle() {
  document.getElementById("birthdaySwitch").setAttribute("aria-checked", birthdaySetting.on ? "true" : "false");
}

// 관리 메뉴 스위치: 켜면 팝업이 다시 뜨고, 끄면 팝업·배너가 모두 숨겨짐 (한나만 보임)
function toggleBirthday() {
  if (!window.cloud || getSavedCode() === "") {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const before = birthdaySetting;
  const next = !before.on;
  onBirthdaySetting({ on: next, resetAt: Date.now() });
  window.cloud.saveBirthday(next).catch(function (e) {
    console.log("생일 설정 저장 실패", e);
    onBirthdaySetting(before);
    alert("저장하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

// ===== 시작 화면 / 버그 제보 =====

const splashStart = Date.now();
let splashDone = false;

// 시작 화면을 부드럽게 걷어냄 (너무 번쩍 사라지지 않게 최소 0.9초는 보여줌)
function hideSplash() {
  if (splashDone) {
    return;
  }
  splashDone = true;
  const wait = Math.max(0, 900 - (Date.now() - splashStart));
  setTimeout(function () {
    const splash = document.getElementById("splash");
    splash.classList.add("hide");
    setTimeout(function () {
      splash.remove();
    }, 500);
  }, wait);
}

// 연결이 안 되거나 오래 걸려도 6초 뒤에는 시작 화면을 걷어냄
setTimeout(hideSplash, 6000);

// 버그 제보창 (내용을 적어 보내면 한나관리자의 카카오톡으로 전달)
let bugLastSent = 0;

function openBug() {
  document.getElementById("bugInput").value = "";
  updateBugCount();
  document.getElementById("bugModal").classList.remove("hidden");
  document.getElementById("bugInput").focus();
}

function closeBug() {
  document.getElementById("bugModal").classList.add("hidden");
}

// 글자 수 표시
function updateBugCount() {
  const n = document.getElementById("bugInput").value.length;
  document.getElementById("bugStatus").textContent = n + " / 50";
}

// 버그 제보 보내기
function sendBug() {
  const input = document.getElementById("bugInput");
  const status = document.getElementById("bugStatus");
  const text = input.value.trim().slice(0, 50);
  if (text === "") {
    status.textContent = "내용을 적어 주세요 (최대 50자)";
    return;
  }
  const user = getUser();
  if (user === "") {
    closeBug();
    openUserModal();
    return;
  }
  if (!cloudConnected) {
    status.textContent = "아직 연결 중이에요. 잠시 후 다시 눌러 주세요.";
    return;
  }
  if (Date.now() - bugLastSent < 30000) {
    status.textContent = "방금 보냈어요. 잠시 후 다시 보내 주세요.";
    return;
  }

  const btn = document.getElementById("bugSendBtn");
  btn.disabled = true;
  status.textContent = "보내는 중이에요…";
  window.cloud.sendBug(text, user).then(function () {
    bugLastSent = Date.now();
    input.value = "";
    status.textContent = "✅ 보냈어요! 한나관리자의 카카오톡으로 전달돼요.";
  }).catch(function (err) {
    console.log("버그 제보 실패", err);
    status.textContent = "⚠ 보내지 못했어요. 인터넷 연결을 확인해 주세요." +
      (err && err.code ? " (" + err.code + ")" : "");
  }).then(function () {
    btn.disabled = false;
  });
}

// ===== 연결 상태 (헤더 오른쪽 아이콘, 누르면 자세한 내용) =====

// 모양이 한쪽으로 쏠리지 않는 ✕ 아이콘 (글자 ✕ 대신 선으로 그림)
function xIcon(size) {
  return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
}

const SYNC_ICONS = { ok: "🟢", wait: "🔄", error: "⚠️" };
let syncTipTimer = null;

let syncWaitTimer = null;
let syncLevel = "wait";
let syncStale = false;

// 아이콘과 자세한 설명을 함께 바꿈 (level: ok / wait / error)
// 오류이거나 30초 넘게 불러오는 중이면 말풍선에 "다시 불러오기" 버튼을 보여줌
function setSync(level, text) {
  const icon = document.getElementById("syncIcon");
  icon.textContent = SYNC_ICONS[level];
  icon.dataset.level = level;
  document.getElementById("syncChip").setAttribute("aria-label", "연결 상태: " + text);
  document.getElementById("syncTipText").textContent = text;

  syncLevel = level;
  if (level === "wait") {
    if (syncWaitTimer === null) {
      syncWaitTimer = setTimeout(function () {
        syncStale = true;
        updateSyncReload();
      }, 30000);
    }
  } else {
    clearTimeout(syncWaitTimer);
    syncWaitTimer = null;
    syncStale = false;
  }
  updateSyncReload();
  alignBell();
}

// "다시 불러오기" 버튼 표시 여부
function updateSyncReload() {
  document.getElementById("syncReloadBtn").hidden = !(syncLevel === "error" || syncStale);
}

// 앱을 새로고침하지 않고 일정·사진·한줄평·소식 연결을 다시 맺음
function reloadCloud() {
  const code = getSavedCode();
  if (code === "") {
    openCodeModal();
    return;
  }
  document.getElementById("syncTip").hidden = true;
  clearTimeout(syncTipTimer);
  connectCloud(code);
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    window.cloud.watchNotes(currentDetailDate, onNotesData);
  }
}

// 아이콘을 누르면 자세한 상태를 말풍선으로 보여주고, 잠시 뒤 닫음
function toggleSyncTip() {
  const tip = document.getElementById("syncTip");
  clearTimeout(syncTipTimer);
  tip.hidden = !tip.hidden;
  if (!tip.hidden) {
    // 다시 불러오기 버튼이 보일 때는 누를 시간을 더 줌
    syncTipTimer = setTimeout(function () {
      tip.hidden = true;
    }, (syncLevel === "error" || syncStale) ? 10000 : 4000);
  }
}

// 말풍선 바깥을 누르면 닫음
document.addEventListener("click", function (e) {
  const tip = document.getElementById("syncTip");
  if (!tip.hidden && !e.target.closest("#syncChip") && !e.target.closest("#syncTip")) {
    tip.hidden = true;
  }
});

// 연결 상태 기호가 오른쪽에 있어서 제목과 겹치지 않게 헤더 오른쪽을 비움 (제목은 아래에서 한 줄에 맞춤)
function alignBell() {
  const hero = document.querySelector(".hero");
  const chip = document.getElementById("syncChip");
  const chipLeft = chip.getBoundingClientRect().left;
  const heroRight = hero.getBoundingClientRect().right;
  hero.style.paddingRight = Math.max(16, Math.round(heroRight - chipLeft + 6)) + "px";
  fitHeroTitle();
}

// 헤더 제목을 한 줄에 맞춤
function fitHeroTitle() {
  const h1 = document.querySelector(".hero h1");
  h1.style.fontSize = "";
  let size = parseFloat(getComputedStyle(h1).fontSize);
  while (h1.scrollWidth > h1.clientWidth + 1 && size > 12) {
    size -= 0.5;
    h1.style.fontSize = size + "px";
  }
}

window.addEventListener("resize", alignBell);
window.addEventListener("load", alignBell);
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(alignBell);
}

// 연결 상태를 아이콘으로 표시
function onCloudStatus(status, errorCode) {
  if (status === "online") {
    setSync("ok", "✓ 가족과 공유 중");
  } else if (status === "syncing") {
    setSync("wait", "동기화 중…");
  } else if (status === "connecting") {
    setSync("wait", "연결 중…");
  } else if (errorCode === "permission-denied") {
    setSync("error", "접근이 거부됐어요 (규칙 확인 필요)");
  } else {
    setSync("error", "연결 오류 (" + (errorCode || "알 수 없음") + ")");
  }
}

// 사진·한줄평 등을 못 읽으면 아이콘이 경고로 바뀌고, 눌러서 이유를 볼 수 있음
window.addEventListener("cloud-read-error", function (e) {
  const code = e.detail.code;
  setSync("error", e.detail.what + "을(를) 못 불러왔어요" + (code ? " (" + code + ")" : ""));
});

// 앱을 오래 백그라운드에 두었다가 다시 열면 사진·한줄평 연결을 새로 맺음
let hiddenAt = 0;
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") {
    hiddenAt = Date.now();
    return;
  }
  if (!cloudConnected || hiddenAt === 0 || Date.now() - hiddenAt < 30000) {
    return;
  }
  hiddenAt = 0;
  watchMonthPhotos();
  window.cloud.watchActivity(Math.max(getSeen(), Date.now() - NOTIF_KEEP_MS), onActivityData);
  window.cloud.watchBirthday(onBirthdaySetting);
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    window.cloud.watchNotes(currentDetailDate, onNotesData);
  }
});

// 앱이 열리면 가족 코드 확인 후 연결
function startSync() {
  const code = getSavedCode();
  if (code === "") {
    hideSplash();
    openCodeModal();
  } else {
    connectCloud(code);
    ensureUser();
  }
}

// ===== 달력 =====

// 달력을 그리는 함수
function drawCalendar() {
  const calendar = document.getElementById("calendar");
  calendar.innerHTML = "";

  const monthBtn = document.getElementById("monthTitle");
  monthBtn.textContent = viewYear + "년 " + (viewMonth + 1) + "월";
  monthBtn.setAttribute("aria-label", viewYear + "년 " + (viewMonth + 1) + "월, 누르면 이번 달로 이동");

  // 장소 탭 (선택된 탭에 밑줄)
  document.getElementById("tabSong").setAttribute("aria-selected", viewPlace === "송정지구" ? "true" : "false");
  document.getElementById("tabHome").setAttribute("aria-selected", viewPlace === "산본집" ? "true" : "false");
  document.getElementById("tabJeju").setAttribute("aria-selected", viewPlace === "제주도" ? "true" : "false");

  const weekNames = ["일", "월", "화", "수", "목", "금", "토"];
  for (let i = 0; i < 7; i++) {
    const head = document.createElement("div");
    head.className = "week-name";
    head.textContent = weekNames[i];
    calendar.appendChild(head);
  }

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const lastDate = new Date(viewYear, viewMonth + 1, 0).getDate();

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "day empty";
    calendar.appendChild(empty);
  }

  const now = new Date();
  const todayString = makeDateString(now.getFullYear(), now.getMonth(), now.getDate());

  for (let d = 1; d <= lastDate; d++) {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "day";

    const dateString = makeDateString(viewYear, viewMonth, d);

    if (dateString === todayString) {
      cell.classList.add("today");
      cell.setAttribute("aria-current", "date");
    }

    // 날짜 숫자
    const number = document.createElement("div");
    number.className = "day-number";
    number.textContent = d;
    cell.appendChild(number);

    // 보고 있는 장소에 있는 사람 이름
    const nameBox = document.createElement("div");
    nameBox.className = "day-names";
    for (let i = 0; i < people.length; i++) {
      if (getPlaces(people[i], dateString).indexOf(viewPlace) >= 0) {
        const line = document.createElement("div");
        line.textContent = people[i];
        nameBox.appendChild(line);
      }
    }
    cell.appendChild(nameBox);

    // 산본집 화면에서 아무도 없으면 빈집 일수 + 색 표시
    if (viewPlace === "산본집" && !hasPersonAtHome(dateString)) {
      const emptyDays = getEmptyDays(dateString);
      const label = document.createElement("div");
      label.className = "day-empty-text";
      label.appendChild(document.createTextNode("빈집"));
      label.appendChild(document.createElement("br"));
      label.appendChild(document.createTextNode(emptyDays + "일차"));
      cell.appendChild(label);

      if (emptyDays === 2) {
        cell.classList.add("warn-yellow");
      } else if (emptyDays === 3) {
        cell.classList.add("warn-orange");
      } else if (emptyDays >= 4) {
        cell.classList.add("warn-red");
      }
    }

    // 날씨(제주도)·사진·밥줬어요·치웠어요 아이콘은 한 줄로 나란히
    const marks = document.createElement("div");
    marks.className = "day-marks";
    const day = days[dateString];

    // 날씨 표시 (장소마다 따로 저장)
    const weather = day && PLACE_DATA[viewPlace].weather ? findWeather(day[PLACE_DATA[viewPlace].weather]) : null;
    if (weather) {
      const w = document.createElement("span");
      w.className = "day-weather";
      w.textContent = weather.icon;
      marks.appendChild(w);
    }

    // 사진이 있는 날은 표시 (산본집·제주도 각각의 사진)
    if (photos[dateString] && photos[dateString].length > 0) {
      const mark = document.createElement("span");
      mark.className = "day-photo";
      mark.textContent = "📷";
      marks.appendChild(mark);
    }

    // 영상이 있는 날은 표시 (산본집·제주도 각각의 영상)
    const videoCount = day ? day[PLACE_DATA[viewPlace].videos] : 0;
    if (videoCount > 0) {
      const vmark = document.createElement("span");
      vmark.className = "day-video";
      vmark.textContent = "🎬";
      marks.appendChild(vmark);
    }

    if (marks.children.length > 0) {
      cell.appendChild(marks);
    }

    // 날짜 칸을 누르면 상세창 열기
    cell.onclick = function () {
      openDetail(dateString);
    };

    calendar.appendChild(cell);
  }
}

// ◀ ▶ 버튼을 누르면 달을 바꾸는 함수
function changeMonth(step) {
  viewMonth = viewMonth + step;
  if (viewMonth < 0) {
    viewMonth = 11;
    viewYear = viewYear - 1;
  }
  if (viewMonth > 11) {
    viewMonth = 0;
    viewYear = viewYear + 1;
  }
  drawCalendar();
  watchMonthPhotos();
}

// 산본집 ↔ 제주도 전환
function switchPlace(place) {
  if (place === viewPlace) {
    return;
  }
  viewPlace = place;
  placeAuto = false;
  drawCalendar();
  watchMonthPhotos();
}

// 월 글자를 누르면 오늘이 있는 달로 돌아옴
function goToday() {
  const now = new Date();
  if (viewYear === now.getFullYear() && viewMonth === now.getMonth()) {
    return;
  }
  viewYear = now.getFullYear();
  viewMonth = now.getMonth();
  drawCalendar();
  watchMonthPhotos();
}

// ===== 일정 입력 =====

// ===== 기간 고르는 달력 (시작일 → 종료일 순서로 누르기) =====

// 기간 달력이 보여주는 달
let pickYear = new Date().getFullYear();
let pickMonth = new Date().getMonth();

// 시작일·종료일 칸의 값이 바뀐 뒤 기간 달력을 다시 맞춤 (시작일이 있는 달로 이동)
function syncPicker() {
  const start = document.getElementById("startDate").value;
  const base = start === "" ? new Date() : new Date(start + "T00:00:00");
  pickYear = base.getFullYear();
  pickMonth = base.getMonth();
  drawRangePicker();
}

// 기간 달력 ◀ ▶ 버튼
function rangeMove(step) {
  pickMonth = pickMonth + step;
  if (pickMonth < 0) {
    pickMonth = 11;
    pickYear = pickYear - 1;
  }
  if (pickMonth > 11) {
    pickMonth = 0;
    pickYear = pickYear + 1;
  }
  drawRangePicker();
}

// 기간 달력에서 날짜를 눌렀을 때
// 처음 누르면 시작일, 다음에 누르면 종료일 (이미 둘 다 있으면 새로 시작)
function pickDate(dateString) {
  const startBox = document.getElementById("startDate");
  const endBox = document.getElementById("endDate");

  if (startBox.value === "" || endBox.value !== "") {
    startBox.value = dateString;
    endBox.value = "";
  } else if (dateString < startBox.value) {
    startBox.value = dateString;
  } else {
    endBox.value = dateString;
  }
  drawRangePicker();
}

// 기간 달력 그리기
function drawRangePicker() {
  const start = document.getElementById("startDate").value;
  const end = document.getElementById("endDate").value;

  document.getElementById("rangeMonthTitle").textContent =
    pickYear + "년 " + (pickMonth + 1) + "월";

  // 가는 날·오는 날 칸 (다음에 누를 칸을 강조)
  setStep("stepStart", start, start === "");
  setStep("stepEnd", end, start !== "" && end === "");

  const box = document.getElementById("rangeCalendar");
  box.className = "range-calendar p-" + PLACE_CLASS[formPlace()];
  box.innerHTML = "";

  const weekNames = ["일", "월", "화", "수", "목", "금", "토"];
  for (let i = 0; i < 7; i++) {
    const head = document.createElement("div");
    head.className = "range-week";
    head.textContent = weekNames[i];
    box.appendChild(head);
  }

  const firstDay = new Date(pickYear, pickMonth, 1).getDay();
  const lastDate = new Date(pickYear, pickMonth + 1, 0).getDate();
  for (let i = 0; i < firstDay; i++) {
    box.appendChild(document.createElement("div"));
  }

  for (let d = 1; d <= lastDate; d++) {
    const ds = makeDateString(pickYear, pickMonth, d);
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = "range-day";
    cell.textContent = d;
    if (ds === todayString()) {
      cell.classList.add("today");
    }

    const last = end === "" ? start : end;
    if (start !== "" && ds >= start && ds <= last) {
      cell.classList.add("in-range");
    }
    if (ds === start) {
      cell.classList.add("range-edge");
    }
    if (ds === last && start !== "") {
      cell.classList.add("range-edge");
    }

    cell.onclick = function () {
      pickDate(ds);
    };
    box.appendChild(cell);
  }
  updateSaveBar();
}

// 일정 입력창 열기 (새 일정)
// 장소 이름표: 색 이름 / 짧은 이름 / "~로"
const PLACE_CLASS = { "산본집": "home", "제주도": "jeju", "송정지구": "song" };
const PLACE_SHORT = { "산본집": "산본집", "제주도": "제주도", "송정지구": "송정" };
const PLACE_TO = { "산본집": "산본집으로", "제주도": "제주도로", "송정지구": "송정으로" };

// 날짜 도우미
function todayString() {
  const t = new Date();
  return makeDateString(t.getFullYear(), t.getMonth(), t.getDate());
}

function shiftDate(ds, n) {
  const d = new Date(ds + "T00:00:00");
  d.setDate(d.getDate() + n);
  return makeDateString(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysBetween(a, b) {
  return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
}

// "11/13(금)"
function shortDay(ds) {
  const d = new Date(ds + "T00:00:00");
  return (d.getMonth() + 1) + "/" + d.getDate() + "(" + "일월화수목금토"[d.getDay()] + ")";
}

// 입력창에서 고른 사람들 / 장소
function checkedPeople() {
  const out = [];
  document.querySelectorAll('input[name="person"]:checked').forEach(function (b) {
    out.push(b.value);
  });
  return out;
}

function formPlace() {
  return document.querySelector('input[name="place"]:checked').value;
}

// 일정 입력창 열기 (preset이 있으면 수정: { ids, people, place, start, end })
// 새 일정이면 이 폰 사용자가 미리 선택되고, 장소는 가장 흔한 제주도
function openForm(preset) {
  preset = preset || {};
  editingIds = preset.ids || [];
  const wanted = preset.people || (getUser() !== "" ? [getUser()] : []);
  document.querySelectorAll('input[name="person"]').forEach(function (b) {
    b.checked = wanted.indexOf(b.value) >= 0;
  });
  document.querySelector('input[name="place"][value="' + (preset.place || "제주도") + '"]').checked = true;
  document.getElementById("startDate").value = preset.start || "";
  document.getElementById("endDate").value = preset.end || "";
  document.getElementById("formTitle").textContent = editingIds.length > 0 ? "일정 수정" : "일정 추가";
  document.getElementById("saveBtn").textContent = editingIds.length > 0 ? "수정 저장" : "일정 추가";
  syncPicker();
  document.getElementById("formToast").hidden = true;
  drawHistory(document.getElementById("formHistory"));
  document.getElementById("formModal").classList.remove("hidden");
  document.querySelector("#formModal .modal-box").scrollTop = 0;
  document.querySelector("#formModal .modal-title button").focus();
}

// 일정 입력창 닫기
function closeForm() {
  editingIds = [];
  document.getElementById("formModal").classList.add("hidden");
}

// 가는 날·오는 날 칸 한 개 그리기
function setStep(id, value, on) {
  const el = document.getElementById(id);
  el.querySelector("b").textContent = value === "" ? "날짜 선택" : shortDay(value);
  el.classList.toggle("set", value !== "");
  el.classList.toggle("on", on);
}

// 저장 전 미리보기용 일정 목록 (수정 중인 일정은 빼고, 지금 고른 일정을 더함)
function previewSchedules(who, place, a, b) {
  const list = schedules.filter(function (s) {
    return editingIds.indexOf(s.id) < 0;
  });
  who.forEach(function (p) {
    list.push({ person: p, place: place, startDate: a, endDate: b });
  });
  // 같은 사람 일정이 겹치면 시작일이 더 늦은 일정이 우선 (onCloudData와 같은 규칙)
  list.sort(function (x, y) {
    return y.startDate.localeCompare(x.startDate);
  });
  return list;
}

// 아래 고정 저장 줄: 한 줄 요약 + 산본집 빈집 일수 + 저장 버튼
function updateSaveBar() {
  const who = checkedPeople();
  const place = formPlace();
  const a = document.getElementById("startDate").value;
  const b = document.getElementById("endDate").value;
  const ready = who.length > 0 && a !== "" && b !== "";
  document.getElementById("saveBtn").disabled = !ready;

  const box = document.getElementById("saveSummary");
  box.innerHTML = "";
  const add = function (tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    box.appendChild(el);
  };
  if (!ready) {
    add("span", "hint-text",
      who.length === 0 ? "누가 가는지 골라 주세요" : a === "" ? "가는 날을 눌러 주세요" : "오는 날을 눌러 주세요");
    return;
  }
  const list = previewSchedules(who, place, a, b);
  const days = daysBetween(a, b) + 1;
  let empty = 0;
  for (let i = 0; i < days; i++) {
    if (!hasPersonAtHome(shiftDate(a, i), list)) {
      empty = empty + 1;
    }
  }
  add("b", "", who.join("·") + " · " + PLACE_SHORT[place] + " 다녀오기");
  add("span", "", days + "일");
  add("span", "sum-tag " + (empty > 0 ? "warn" : "ok"),
    empty > 0 ? "산본집 빈집 " + empty + "일" : "산본집은 계속 누가 있어요");
}

// "일정 추가" (또는 "수정 저장") 버튼을 눌렀을 때 실행되는 함수
function addSchedule() {
  const who = checkedPeople();
  const place = formPlace();
  const startDate = document.getElementById("startDate").value;
  const endDate = document.getElementById("endDate").value;

  if (who.length === 0 || startDate === "" || endDate === "" || endDate < startDate) {
    return;
  }

  if (!window.cloud || getSavedCode() === "") {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }

  // 새로 넣을 일정 (선택한 사람마다 하나씩)
  const items = who.map(function (p) {
    return { person: p, place: place, startDate: startDate, endDate: endDate };
  });

  // 수정 중이면 기존 일정은 지우고 새로 저장
  window.cloud.save(editingIds.slice(), items).catch(function (e) {
    console.log("저장 실패", e);
    alert("저장하지 못했어요. 인터넷 연결과 가족 코드를 확인해 주세요.");
  });

  closeForm();
  openLoc(startDate, "저장했어요");
}

// ===== 날짜 상세 =====

// 날짜 상세창 열기 (keepFocus가 true면 포커스를 옮기지 않음)
function openDetail(dateString, keepFocus) {
  currentDetailDate = dateString;
  document.getElementById("detailTitle").textContent =
    new Intl.DateTimeFormat("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short"
    }).format(new Date(dateString + "T00:00:00"));


  // 날씨는 산본집·제주도에서만
  document.getElementById("weatherSection").hidden = !PLACE_DATA[viewPlace].weather;
  drawDetailWeather();
  if (!keepFocus) {
    // 새로 열 때는 첫 사진부터 보여줌
    lastPhotoCount = (photos[dateString] || []).length;
    document.getElementById("detailPhoto").innerHTML = "";
  }
  drawDetailPhoto();
  if (!keepFocus) {
    startNotes();
    startVideos();
  }

  document.getElementById("detailModal").classList.remove("hidden");
  if (!keepFocus) {
    document.querySelector("#detailModal .modal-title button").focus();
  }
}

// 상세창의 사진 칸 그리기
function drawDetailPhoto() {
  const box = document.getElementById("detailPhoto");
  // 다시 그려도 보던 위치를 유지하려고 미리 기억
  const oldStrip = box.querySelector(".photo-strip");
  const oldScroll = oldStrip ? oldStrip.scrollLeft : 0;
  box.querySelectorAll("video").forEach(function (v) {
    v.pause();
  });
  if (videoObserver) {
    videoObserver.disconnect();
    videoObserver = null;
  }
  box.innerHTML = "";

  const list = photos[currentDetailDate] || [];
  const vids = dayVideos;
  const total = list.length + vids.length;
  const user = getUser();

  // 아직 다 받아오지 못했으면 "없음"으로 오해하지 않게 안내
  if (total === 0 && (!photosLoaded || !videosLoaded) && cloudConnected) {
    const loading = document.createElement("div");
    loading.className = "photo-by";
    loading.textContent = "사진 불러오는 중이에요…";
    box.appendChild(loading);
  }

  if (total > 0) {
    // 좌우로 밀어서 넘기는 띠 (사진·영상 구분 없이 가장 최근에 올린 것이 맨 앞, 영상은 보이면 자동 재생)
    const strip = document.createElement("div");
    strip.className = "photo-strip";
    const slides = [];

    const counter = document.createElement("div");
    counter.className = "photo-count";
    counter.textContent = "1 / " + total;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const slide = document.createElement("div");
      slide.className = "photo-slide";

      // 세로 비율(3:4) 틀을 사진으로 가득 채움 (누르면 원본 전체를 크게 보는 창이 열림)
      const frame = document.createElement("div");
      frame.className = "photo-frame";
      const img = document.createElement("img");
      img.src = p.image;
      img.alt = currentDetailDate + " 사진 " + (i + 1);
      frame.appendChild(img);
      frame.onclick = function () {
        openPhotoViewer(p.image, img.alt);
      };
      slide.appendChild(frame);

      const by = document.createElement("div");
      by.className = "photo-by";
      by.textContent = p.by ? "📷 " + p.by + " 님이 올렸어요" : "📷";
      slide.appendChild(by);

      // 내가 올린 사진(올린 사람이 기록되지 않은 옛 사진 포함)만 삭제 버튼 표시
      if (!p.by || p.by === user) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "icon-btn photo-del";
        delBtn.innerHTML = xIcon(14);
        delBtn.setAttribute("aria-label", "사진 삭제");
        delBtn.onclick = function (e) {
          e.stopPropagation();
          deletePhoto(p.id);
        };
        // 팝업 닫기(✕)와 같은 줄에 있지 않도록 사진 왼쪽 아래에 둠
        frame.appendChild(delBtn);
      }

      slides.push({ at: p.savedAt || 0, el: slide });
    }

    for (let i = 0; i < vids.length; i++) {
      const v = vids[i];
      const slide = document.createElement("div");
      slide.className = "photo-slide video-slide";

      const frame = document.createElement("div");
      frame.className = "photo-frame video-frame";
      const video = document.createElement("video");
      video.src = v.video;
      video.loop = true;
      video.controls = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "metadata";
      // 폰에서 줄인 영상은 길이 정보가 비어 있어서, 한 번 끝까지 건너뛰어 길이를 알아내야 재생 바가 움직임
      video.addEventListener("loadedmetadata", function fixDuration() {
        if (video.duration === Infinity) {
          video.removeEventListener("loadedmetadata", fixDuration);
          video.currentTime = 1e101;
          video.addEventListener("timeupdate", function back() {
            video.removeEventListener("timeupdate", back);
            video.currentTime = 0;
          });
        }
      });
      frame.appendChild(video);
      slide.appendChild(frame);

      const by = document.createElement("div");
      by.className = "photo-by";
      by.textContent = "🎬 " + (v.by ? v.by + " 님이 올렸어요" : "영상");
      slide.appendChild(by);

      if (!v.by || v.by === user) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "icon-btn photo-del";
        delBtn.innerHTML = xIcon(14);
        delBtn.setAttribute("aria-label", "영상 삭제");
        delBtn.onclick = function (e) {
          e.stopPropagation();
          deleteVideo(v.id);
        };
        frame.appendChild(delBtn);
      }

      slides.push({ at: v.savedAt || 0, el: slide });
    }

    // 올린 시각이 같으면 사진 → 영상 순서를 유지 (정렬은 순서를 바꾸지 않는 안정 정렬)
    slides.sort(function (a, b) {
      return b.at - a.at;
    });
    slides.forEach(function (sl) {
      strip.appendChild(sl.el);
    });

    // 지금 보고 있는 번호 표시
    strip.addEventListener("scroll", function () {
      // (창이 아직 안 열려 폭이 0일 때는 1번째로 봄)
      const n = Math.round(strip.scrollLeft / (strip.clientWidth || 1)) + 1;
      counter.textContent = Math.min(n, total) + " / " + total;
    });

    box.appendChild(strip);
    box.appendChild(counter);

    // 영상 칸이 화면에 60% 이상 보이면 자동 재생, 벗어나면 멈춤
    if (vids.length > 0 && "IntersectionObserver" in window) {
      videoObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && en.intersectionRatio >= 0.6) {
            playVideo(en.target);
          } else {
            en.target.pause();
          }
        });
      }, { root: strip, threshold: [0, 0.6, 1] });
      strip.querySelectorAll("video").forEach(function (v) {
        videoObserver.observe(v);
      });
    }

    // 새로 늘었으면 가장 최근 것(맨 왼쪽)으로 이동
    strip.scrollLeft = total > lastPhotoCount ? 0 : oldScroll;
    strip.dispatchEvent(new Event("scroll"));
  }
  lastPhotoCount = total;

  // 카메라 / 앨범 / 영상 버튼은 줄바꿈 없이 한 줄에
  const actions = document.createElement("div");
  actions.className = "photo-actions";
  box.appendChild(actions);

  // 카메라로 바로 찍기 / 앨범(갤러리·구글 포토 등)에서 고르기를 나눠서 항상 둘 다 고를 수 있게
  const cameraBtn = document.createElement("button");
  cameraBtn.type = "button";
  cameraBtn.className = "photo-add";
  cameraBtn.textContent = "📷 카메라";
  cameraBtn.disabled = photoBusy;
  cameraBtn.onclick = function () {
    document.getElementById("cameraInput").click();
  };
  actions.appendChild(cameraBtn);

  const albumBtn = document.createElement("button");
  albumBtn.type = "button";
  albumBtn.className = "photo-add";
  albumBtn.textContent = "🖼 앨범 " + list.length + "/" + MAX_PHOTOS;
  albumBtn.disabled = photoBusy;
  albumBtn.onclick = function () {
    document.getElementById("photoInput").click();
  };
  actions.appendChild(albumBtn);

  const videoBtn = document.createElement("button");
  videoBtn.type = "button";
  videoBtn.className = "photo-add";
  videoBtn.textContent = "🎬 영상 " + vids.length + "/" + MAX_VIDEOS;
  videoBtn.disabled = photoBusy;
  videoBtn.onclick = function () {
    if (vids.length >= MAX_VIDEOS) {
      alert("영상은 날짜마다 " + MAX_VIDEOS + "개까지 올릴 수 있어요.\n올린 영상을 지운 뒤 다시 올려 주세요.");
      return;
    }
    document.getElementById("videoInput").click();
  };
  actions.appendChild(videoBtn);

  if (photoBusy) {
    // 진행 막대 + 퍼센트 (퍼센트를 모르면 막대가 계속 흐름)
    const busyBox = document.createElement("div");
    busyBox.className = "busy-box";
    busyBox.id = "photoBusyNote";
    busyBox.setAttribute("role", "progressbar");
    busyBox.setAttribute("aria-valuemin", "0");
    busyBox.setAttribute("aria-valuemax", "100");

    const row = document.createElement("div");
    row.className = "busy-row";
    const label = document.createElement("span");
    label.id = "busyLabel";
    const pct = document.createElement("span");
    pct.id = "busyPct";
    row.appendChild(label);
    row.appendChild(pct);
    busyBox.appendChild(row);

    const track = document.createElement("div");
    track.className = "busy-track";
    const fill = document.createElement("div");
    fill.id = "busyFill";
    fill.className = "busy-fill";
    track.appendChild(fill);
    busyBox.appendChild(track);

    const hint = document.createElement("div");
    hint.id = "busyHint";
    hint.className = "busy-hint";
    busyBox.appendChild(hint);

    box.appendChild(busyBox);
    paintBusy();
  }

  if (list.length >= MAX_PHOTOS) {
    const note = document.createElement("div");
    note.className = "photo-by";
    note.textContent = "5장이 넘으면 가장 오래된 사진이 자동으로 지워져요";
    box.appendChild(note);
  }
}

// 진행 막대·퍼센트·안내 글을 지금 값으로 그림
function paintBusy() {
  const box = document.getElementById("photoBusyNote");
  if (!box) {
    return;
  }
  const known = photoBusyPct !== null;
  const pct = known ? Math.max(0, Math.min(100, Math.round(photoBusyPct))) : 0;
  document.getElementById("busyLabel").textContent = photoBusyText || "올리는 중";
  document.getElementById("busyPct").textContent = known ? pct + "%" : "";
  const fill = document.getElementById("busyFill");
  fill.classList.toggle("indeterminate", !known);
  fill.style.width = known ? pct + "%" : "";
  document.getElementById("busyHint").textContent = photoBusyHint;
  box.setAttribute("aria-label", photoBusyText || "올리는 중");
  if (known) {
    box.setAttribute("aria-valuenow", String(pct));
  } else {
    box.removeAttribute("aria-valuenow");
  }
}

// 올리는 중 상태 바꾸기 (화면을 다시 그리지 않고 막대만 갱신)
function setBusyInfo(text, pct, hint) {
  photoBusyText = text;
  photoBusyPct = pct;
  photoBusyHint = hint || "";
  paintBusy();
}

// 영상을 소리와 함께 재생하고, 자동 재생이 막히면 소리를 끄고 재생
function playVideo(v) {
  v.muted = false;
  const p = v.play();
  if (p && p.catch) {
    p.catch(function () {
      v.muted = true;
      v.play().catch(function () {});
    });
  }
}

// 일정 시간 안에 끝나지 않으면 실패로 처리 (조용히 멈추는 일이 없게)
function withTimeout(promise, ms, message) {
  return new Promise(function (resolve, reject) {
    const timer = setTimeout(function () {
      reject(new Error(message));
    }, ms);
    promise.then(function (value) {
      clearTimeout(timer);
      resolve(value);
    }, function (error) {
      clearTimeout(timer);
      reject(error);
    });
  });
}

// 캔버스를 JPEG 글자로 (너무 크면 화질을 낮춰서 다시, 저장소 한도 약 1MB)
function encodeCanvas(canvas) {
  let quality = 0.7;
  let result = canvas.toDataURL("image/jpeg", quality);
  while (result.length > 700000 && quality > 0.3) {
    quality = quality - 0.1;
    result = canvas.toDataURL("image/jpeg", quality);
  }
  return result;
}

// 사진을 줄여서 글자(JPEG data URL)로 바꾸기 (긴 변 900px)
function shrinkPhoto(file) {
  return readPhoto(file).then(function (pic) {
    const scale = Math.min(1, 900 / Math.max(pic.width, pic.height));
    const base = document.createElement("canvas");
    base.width = Math.max(1, Math.round(pic.width * scale));
    base.height = Math.max(1, Math.round(pic.height * scale));
    const ctx = base.getContext("2d");
    // PNG처럼 투명한 사진이 까맣게 저장되지 않도록 흰 배경을 먼저 깔기
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, base.width, base.height);
    ctx.drawImage(pic.source, 0, 0, base.width, base.height);
    if (pic.close) {
      pic.close();
    }
    let result = encodeCanvas(base);
    // 그래도 크면 크기를 20%씩 더 줄여서 한도 안에 넣기
    let side = Math.max(base.width, base.height);
    while (result.length > 700000 && side > 300) {
      side = Math.round(side * 0.8);
      const ratio = side / Math.max(base.width, base.height);
      const small = document.createElement("canvas");
      small.width = Math.max(1, Math.round(base.width * ratio));
      small.height = Math.max(1, Math.round(base.height * ratio));
      small.getContext("2d").drawImage(base, 0, 0, small.width, small.height);
      result = encodeCanvas(small);
    }
    if (!result.startsWith("data:image/jpeg")) {
      throw new Error("사진을 JPEG로 바꾸지 못했어요");
    }
    return result;
  });
}

// 사진 파일을 통째로 먼저 읽어 두기 (구글 포토 등에서 고른 사진이 나중에 못 읽히는 일을 막음)
function readFileBytes(file) {
  const failMessage = "사진 파일을 읽지 못했어요. 구글 포토의 사진이라면 먼저 폰에 저장한 뒤 다시 골라 주세요";
  if (file.arrayBuffer) {
    return file.arrayBuffer().then(function (buffer) {
      return new Blob([buffer], { type: file.type || "image/jpeg" });
    }, function () {
      throw new Error(failMessage);
    });
  }
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () {
      resolve(new Blob([reader.result], { type: file.type || "image/jpeg" }));
    };
    reader.onerror = function () {
      reject(new Error(failMessage));
    };
    reader.readAsArrayBuffer(file);
  });
}

// 방법 1: createImageBitmap (큰 사진·회전 정보에 강함)
function decodeWithBitmap(blob) {
  if (!window.createImageBitmap) {
    return Promise.reject(new Error("createImageBitmap 없음"));
  }
  return createImageBitmap(blob, { imageOrientation: "from-image" }).catch(function () {
    return createImageBitmap(blob);
  }).then(function (bmp) {
    return {
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      close: function () {
        bmp.close();
      }
    };
  });
}

// 방법 2: <img>로 읽기
function decodeWithImage(blob) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        reject(new Error("크기를 알 수 없는 사진"));
        return;
      }
      resolve({ source: img, width: width, height: height });
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("img 읽기 실패"));
    };
    img.src = url;
  });
}

// HEIC/HEIF 사진인지 확인 (갤럭시·아이폰의 "고효율" 사진은 Chrome이 못 읽어요)
function isHeicPhoto(file, blob) {
  const name = (file.name || "").toLowerCase();
  if (/hei[cf]/.test(file.type || "") || /\.(heic|heif)$/.test(name)) {
    return Promise.resolve(true);
  }
  // 이름·형식이 비어 있어도 파일 머리말(ftyp + heic 계열 이름표)로 한 번 더 확인
  return blob.slice(0, 32).arrayBuffer().then(function (buffer) {
    const head = new TextDecoder("latin1").decode(new Uint8Array(buffer));
    return head.indexOf("ftyp") === 4 && /(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(head);
  }, function () {
    return false;
  });
}

// HEIC 변환 도구는 필요할 때만 불러와요 (같은 폴더의 heic2any.min.js)
function loadHeicLib() {
  if (window.heic2any) {
    return Promise.resolve();
  }
  return new Promise(function (resolve, reject) {
    const tag = document.createElement("script");
    tag.src = "heic2any.min.js";
    tag.onload = function () {
      resolve();
    };
    tag.onerror = function () {
      reject(new Error("HEIC 변환 도구를 불러오지 못했어요"));
    };
    document.head.appendChild(tag);
  });
}

// HEIC 사진을 JPEG로 바꾸기
function convertHeic(blob) {
  return loadHeicLib().then(function () {
    return withTimeout(window.heic2any({ blob: blob, toType: "image/jpeg", quality: 0.8 }), 60000,
      "HEIC 사진 변환 시간이 너무 오래 걸려요");
  }).then(function (result) {
    return Array.isArray(result) ? result[0] : result;
  });
}

// 사진 읽기 (방법 1 → 방법 2, 각각 20초 제한)
function decodePhoto(blob) {
  return withTimeout(decodeWithBitmap(blob), 20000, "읽기 시간 초과").catch(function () {
    return withTimeout(decodeWithImage(blob), 20000, "읽기 시간 초과");
  });
}

// 사진 파일 읽기: 파일을 먼저 통째로 읽고, 못 읽으면 HEIC인지 확인해서 JPEG로 바꾼 뒤 다시 읽기
function readPhoto(file) {
  return readFileBytes(file).then(function (blob) {
    return decodePhoto(blob).catch(function (firstError) {
      return isHeicPhoto(file, blob).then(function (isHeic) {
        if (!isHeic) {
          throw firstError;
        }
        return convertHeic(blob).then(decodePhoto);
      });
    }).catch(function (error) {
      throw new Error("사진을 읽지 못했어요 (" + (file.type || "형식 알 수 없음") + "). " +
        (error && error.message ? "[" + error.message + "] " : "") + "다른 사진으로 다시 올려 주세요");
    });
  });
}

// 사진 올리는 중 표시 켜고 끄기 (그동안 버튼을 막아서 중복 업로드 방지)
function setPhotoBusy(busy) {
  photoBusy = busy;
  drawDetailPhoto();
}

// 사진 크게 보기 팝업 (사진이나 바깥쪽을 누르면 닫힘)
function openPhotoViewer(src, alt) {
  closePhotoViewer();
  const viewer = document.createElement("div");
  viewer.id = "photoViewer";
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.setAttribute("aria-label", "사진 크게 보기");
  viewer.onclick = closePhotoViewer;

  const img = document.createElement("img");
  img.src = src;
  img.alt = alt;
  viewer.appendChild(img);

  const close = document.createElement("button");
  close.type = "button";
  close.className = "round-btn";
  close.innerHTML = xIcon(18);
  close.setAttribute("aria-label", "닫기");
  close.onclick = closePhotoViewer;
  viewer.appendChild(close);

  document.body.appendChild(viewer);
}

function closePhotoViewer() {
  const viewer = document.getElementById("photoViewer");
  if (viewer) {
    viewer.remove();
  }
}

// 사진을 고르면 줄여서 저장
function onPhotoChosen(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) {
    return;
  }
  if (!cloudConnected) {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const user = getUser();
  if (user === "") {
    openUserModal();
    return;
  }
  if (photoBusy) {
    return;
  }
  const date = currentDetailDate;
  const collectionName = photoCollection();
  photoBusyText = "사진 올리는 중";
  photoBusyPct = null;
  photoBusyHint = "";
  setPhotoBusy(true);
  shrinkPhoto(file).then(function (image) {
    // 넣고 나서 MAX_PHOTOS장을 넘는 만큼 오래된 사진부터 지움
    const current = photos[date] || [];
    const overflow = current.length + 1 - MAX_PHOTOS;
    const deleteIds = [];
    for (let i = 0; i < overflow; i++) {
      deleteIds.push(current[i].id);
    }
    // 인터넷이 불안정하면 저장이 끝없이 대기할 수 있어서 30초 제한
    return withTimeout(window.cloud.addPhoto(collectionName, date, image, user, deleteIds), 30000,
      "저장이 오래 걸려요. 인터넷이 연결되면 자동으로 올라갈 수 있으니 잠시 뒤 확인해 주세요");
  }).catch(function (err) {
    console.log("사진 저장 실패", err);
    alert("사진을 올리지 못했어요.\n" + (err.message || err.code || "알 수 없는 오류") +
      (err.code ? "\n(오류 코드: " + err.code + ")" : ""));
  }).then(function () {
    setPhotoBusy(false);
  });
}

// 사진 삭제
function deletePhoto(id) {
  if (!confirm("이 사진을 삭제할까요?")) {
    return;
  }
  window.cloud.removePhoto(photoCollection(), id).catch(function (err) {
    console.log("사진 삭제 실패", err);
    alert("삭제하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

// ===== 영상 (날짜·장소마다 최대 2개, 10초, 폰에서 줄여서 올림) =====

// 지금 보고 있는 장소의 영상 저장 위치
function videoCollection() {
  return PLACE_DATA[viewPlace].videos;
}

// 상세창을 열 때: 그 날짜의 영상 받아오기 시작
function startVideos() {
  dayVideos = [];
  videosLoaded = false;
  if (cloudConnected) {
    window.cloud.watchVideos(videoCollection(), currentDetailDate, onVideoData);
  }
}

// 영상이 도착하거나 바뀌면 실행
function onVideoData(list) {
  dayVideos = list;
  videosLoaded = true;
  if (!document.getElementById("detailModal").classList.contains("hidden")) {
    drawDetailPhoto();
  }
}

// 영상 파일의 길이(초) 알아내기
function readVideoMeta(url) {
  return new Promise(function (resolve, reject) {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = function () {
      resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
    };
    v.onerror = function () {
      reject(new Error("이 영상은 읽을 수 없어요. 다른 영상으로 올려 주세요"));
    };
    v.src = url;
  });
}

let trimJob = null; // 10초 넘는 영상을 편집 중일 때 { file, url, duration }

// 영상을 고르면: 10초 이하는 바로 줄여서 올리고, 넘으면 구간 고르는 창을 띄움
function onVideoChosen(e) {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) {
    return;
  }
  if (!cloudConnected) {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const user = getUser();
  if (user === "") {
    openUserModal();
    return;
  }
  if (photoBusy) {
    return;
  }
  if (dayVideos.length >= MAX_VIDEOS) {
    alert("영상은 날짜마다 " + MAX_VIDEOS + "개까지 올릴 수 있어요.");
    return;
  }
  const url = URL.createObjectURL(file);
  readVideoMeta(url).then(function (meta) {
    if (meta.duration > MAX_VIDEO_SEC + 0.3) {
      openTrim(file, url, meta.duration);
    } else {
      uploadVideo(file, url, 0, Math.min(meta.duration, MAX_VIDEO_SEC));
    }
  }).catch(function (err) {
    URL.revokeObjectURL(url);
    alert(err.message || "영상을 읽지 못했어요");
  });
}

function formatSec(sec) {
  const s = Math.round(sec * 10) / 10;
  const m = Math.floor(s / 60);
  const rest = (s - m * 60).toFixed(1);
  return m + ":" + (rest < 10 ? "0" : "") + rest;
}

// 10초 넘는 영상: 올릴 10초 구간을 고르는 창
function openTrim(file, url, duration) {
  trimJob = { file: file, url: url, duration: duration };
  const video = document.getElementById("trimVideo");
  const slider = document.getElementById("trimStart");
  document.getElementById("trimHint").textContent =
    "영상이 " + Math.round(duration) + "초예요. " + MAX_VIDEO_SEC + "초까지만 올릴 수 있어서 올릴 구간을 골라 주세요.";
  video.src = url;
  slider.min = 0;
  slider.max = Math.max(0, duration - MAX_VIDEO_SEC).toFixed(1);
  slider.value = 0;
  document.getElementById("trimModal").classList.remove("hidden");
  updateTrim();
}

// 슬라이더를 움직이면 미리보기도 그 위치로, 구간 끝에 닿으면 처음으로 되돌려 반복
function updateTrim() {
  const video = document.getElementById("trimVideo");
  const start = parseFloat(document.getElementById("trimStart").value) || 0;
  document.getElementById("trimInfo").textContent =
    formatSec(start) + " ~ " + formatSec(start + MAX_VIDEO_SEC);
  video.currentTime = start;
}

function closeTrim() {
  const video = document.getElementById("trimVideo");
  video.pause();
  video.removeAttribute("src");
  video.load();
  document.getElementById("trimModal").classList.add("hidden");
  if (trimJob) {
    URL.revokeObjectURL(trimJob.url);
    trimJob = null;
  }
}

function confirmTrim() {
  if (!trimJob) {
    return;
  }
  const job = trimJob;
  const start = parseFloat(document.getElementById("trimStart").value) || 0;
  trimJob = null; // closeTrim이 주소를 지우지 않게 (올리는 동안 필요)
  document.getElementById("trimModal").classList.add("hidden");
  document.getElementById("trimVideo").pause();
  uploadVideo(job.file, job.url, start, MAX_VIDEO_SEC);
}

// 영상의 [start, start+len]초 구간을 작게 다시 녹화해서 글자(data URL)로 바꾸기
// (영상 틀을 그대로 두고 480px로 줄이고 약 400kbps, 소리는 32kbps)
function compressVideo(url, start, len, bitrate, onProgress) {
  return new Promise(function (resolve, reject) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
      reject(new Error("이 브라우저에서는 영상을 줄일 수 없어요. 크롬으로 열어 주세요"));
      return;
    }
    const mime = ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"].find(function (m) {
      return MediaRecorder.isTypeSupported(m);
    });
    if (!mime) {
      reject(new Error("이 브라우저는 영상 줄이기를 지원하지 않아요"));
      return;
    }
    const v = document.createElement("video");
    v.playsInline = true;
    v.preload = "auto";
    v.src = url;
    v.onerror = function () {
      reject(new Error("이 영상은 읽을 수 없어요. 다른 영상으로 올려 주세요"));
    };

    v.onloadedmetadata = function () {
      const scale = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
      // 인코더가 짝수 크기를 좋아해서 2의 배수로 맞춤
      const w = Math.max(2, Math.round(v.videoWidth * scale / 2) * 2);
      const h = Math.max(2, Math.round(v.videoHeight * scale / 2) * 2);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");

      const stream = canvas.captureStream(24);
      let audioCtx = null;
      try {
        // 소리는 화면에 틀지 않고 녹화에만 넣음
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const src = audioCtx.createMediaElementSource(v);
        const dest = audioCtx.createMediaStreamDestination();
        src.connect(dest);
        dest.stream.getAudioTracks().forEach(function (t) {
          stream.addTrack(t);
        });
      } catch (err) {
        audioCtx = null; // 소리를 못 잡으면 소리 없이 올림
      }

      const chunks = [];
      let rec;
      try {
        rec = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: bitrate,
          audioBitsPerSecond: 32000
        });
      } catch (err) {
        reject(new Error("영상 줄이기를 시작하지 못했어요"));
        return;
      }
      rec.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      let finished = false;
      function cleanup() {
        finished = true;
        v.pause();
        v.removeAttribute("src");
        v.load();
        if (audioCtx) {
          audioCtx.close().catch(function () {});
        }
        stream.getTracks().forEach(function (t) {
          t.stop();
        });
      }
      rec.onstop = function () {
        cleanup();
        const blob = new Blob(chunks, { type: "video/webm" });
        const reader = new FileReader();
        reader.onload = function () {
          resolve({ video: reader.result, mime: "video/webm", duration: Math.round(len * 10) / 10 });
        };
        reader.onerror = function () {
          reject(new Error("영상을 저장 형식으로 바꾸지 못했어요"));
        };
        reader.readAsDataURL(blob);
      };

      function draw() {
        if (finished) {
          return;
        }
        ctx.drawImage(v, 0, 0, w, h);
        const done = v.currentTime - start;
        if (onProgress) {
          onProgress(Math.min(1, Math.max(0, done / len)));
        }
        if (done >= len - 0.05 || v.ended) {
          if (rec.state !== "inactive") {
            rec.stop();
          }
          return;
        }
        requestAnimationFrame(draw);
      }

      v.onseeked = function () {
        v.onseeked = null;
        if (audioCtx && audioCtx.state === "suspended") {
          audioCtx.resume().catch(function () {});
        }
        rec.start(500);
        const p = v.play();
        if (p && p.catch) {
          p.catch(function () {
            cleanup();
            reject(new Error("영상을 재생하지 못해 줄일 수 없어요. 다시 시도해 주세요"));
          });
        }
        requestAnimationFrame(draw);
      };
      v.currentTime = start;
    };
  });
}

// 영상을 줄여서 올리기 (너무 크면 화질을 낮춰서 한 번 더)
function uploadVideo(file, url, start, len) {
  const user = getUser();
  const date = currentDetailDate;
  const collectionName = videoCollection();
  photoBusyText = "영상 줄이는 중";
  photoBusyPct = 0;
  photoBusyHint = "끝날 때까지 이 화면을 켜 두세요";
  setPhotoBusy(true);

  function progress(ratio) {
    setBusyInfo(photoBusyText, ratio * 100, photoBusyHint);
  }

  // 올리는 사이에 같은 날짜를 다시 열면 어긋날 수 있어서, 비어 있는 칸(1·2)을 지금 다시 확인
  compressVideo(url, start, len, 380000, progress).then(function (res) {
    if (res.video.length > 900000) {
      setBusyInfo("용량이 커서 화질을 낮춰 다시 줄이는 중", 0, photoBusyHint);
      return compressVideo(url, start, len, 220000, progress);
    }
    return res;
  }).then(function (res) {
    if (res.video.length > 950000) {
      throw new Error("영상이 너무 커서 올릴 수 없어요. 더 짧거나 단순한 영상으로 올려 주세요");
    }
    const used = {};
    dayVideos.forEach(function (v) {
      used[v.id] = true;
    });
    let slot = 0;
    for (let n = 1; n <= MAX_VIDEOS; n++) {
      if (!used[date + "_" + n]) {
        slot = n;
        break;
      }
    }
    if (slot === 0) {
      throw new Error("영상은 날짜마다 " + MAX_VIDEOS + "개까지 올릴 수 있어요");
    }
    setBusyInfo("영상 올리는 중", null, "");
    return withTimeout(
      window.cloud.addVideo(collectionName, date, slot, res.video, res.mime, res.duration, user, dayVideos.length + 1),
      30000,
      "저장이 오래 걸려요. 인터넷이 연결되면 자동으로 올라갈 수 있으니 잠시 뒤 확인해 주세요"
    );
  }).catch(function (err) {
    console.log("영상 저장 실패", err);
    alert("영상을 올리지 못했어요.\n" + (err.message || err.code || "알 수 없는 오류") +
      (err.code ? "\n(오류 코드: " + err.code + ")" : ""));
  }).then(function () {
    URL.revokeObjectURL(url);
    photoBusyText = "";
    photoBusyPct = null;
    photoBusyHint = "";
    setPhotoBusy(false);
  });
}

// 영상 삭제
function deleteVideo(id) {
  if (!confirm("이 영상을 삭제할까요?")) {
    return;
  }
  window.cloud.removeVideo(videoCollection(), currentDetailDate, id, Math.max(0, dayVideos.length - 1)).catch(function (err) {
    console.log("영상 삭제 실패", err);
    alert("삭제하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

// key로 날씨 정보 찾기 (없으면 null)
function findWeather(key) {
  for (let i = 0; i < weatherList.length; i++) {
    if (weatherList[i].key === key) {
      return weatherList[i];
    }
  }
  return null;
}

// 상세창의 날씨 선택 버튼 그리기 (같은 걸 다시 누르면 해제)
function drawDetailWeather() {
  const box = document.getElementById("detailWeather");
  box.innerHTML = "";

  const day = days[currentDetailDate];
  const selected = day ? day[PLACE_DATA[viewPlace].weather] : "";

  for (let i = 0; i < weatherList.length; i++) {
    const w = weatherList[i];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = w.icon + " " + w.label;
    btn.setAttribute("aria-pressed", w.key === selected ? "true" : "false");
    btn.onclick = function () {
      chooseWeather(w.key === selected ? "" : w.key);
    };
    box.appendChild(btn);
  }
}

// 날씨 저장
function chooseWeather(key) {
  const user = getUser();
  if (user === "") {
    openUserModal();
    return;
  }
  if (!cloudConnected) {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const fields = { weatherBy: user };
  fields[PLACE_DATA[viewPlace].weather] = key;
  window.cloud.saveDay(currentDetailDate, fields).catch(function (err) {
    console.log("날씨 저장 실패", err);
    alert("저장하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

// ===== 한줄평 (하루 최대 10개, 넘치면 오래된 것부터 삭제) =====

// 상세창을 열 때: 그 날짜의 한줄평 받아오기 시작
function startNotes() {
  notes = [];
  rawNotes = [];
  notesLoaded = false;
  resetNoteForm();
  drawDetailNotes();
  if (cloudConnected) {
    window.cloud.watchNotes(currentDetailDate, onNotesData);
  }
}

// 저장소에서 받은 한줄평 (장소 구분 전)
let rawNotes = [];

// 한줄평이 도착하거나 바뀌면 실행
function onNotesData(list) {
  rawNotes = list;
  notesLoaded = true;
  buildNotes();
  drawDetailNotes();
}

// 보고 있는 장소의 한줄평 목록 만들기 (오래된 것이 위, 새 것이 아래)
// - 장소가 없는 옛날 글은 산본집 글로 봄
// - 맨 처음 방식(하루 한 줄, days에 저장)으로 쓴 글도 산본집에 보여줌
function buildNotes() {
  const list = [];
  for (let i = 0; i < rawNotes.length; i++) {
    if ((rawNotes[i].place || "산본집") === viewPlace) {
      list.push(rawNotes[i]);
    }
  }

  const day = days[currentDetailDate];
  if (viewPlace === "산본집" && day && day.note) {
    list.push({
      id: "legacy",
      text: day.note,
      by: day.noteBy || "",
      createdAt: 0
    });
  }

  list.sort(function (a, b) {
    return a.createdAt - b.createdAt;
  });
  notes = list;
}

// 입력칸을 새 한줄평 쓰기 상태로 되돌림
function resetNoteForm() {
  editingNoteId = "";
  document.getElementById("noteInput").value = "";
  hideTagSuggest();
  document.getElementById("noteSaveBtn").textContent = "저장";
  document.getElementById("noteCancelBtn").hidden = true;
}

// 글 안의 @이름에서 태그할 사람을 뽑음 (나는 뺌, 같은 사람은 한 번만)
function noteTagsFromText(text) {
  const out = [];
  let m;
  TAG_FIND.lastIndex = 0;
  while ((m = TAG_FIND.exec(text)) !== null) {
    if (m[1] !== getUser() && out.indexOf(m[1]) < 0) {
      out.push(m[1]);
    }
  }
  return out;
}

// 커서 바로 앞에서 "@글자"를 입력하는 중이면 그 위치와 글자를 돌려줌 (아니면 null)
function tagQuery(input) {
  const before = input.value.slice(0, input.selectionStart);
  const m = before.match(/(^|\s)@([^\s@]*)$/);
  return m ? { query: m[2], start: before.length - m[2].length - 1 } : null;
}

function hideTagSuggest() {
  const box = document.getElementById("tagSuggest");
  box.hidden = true;
  box.innerHTML = "";
}

// @를 치면 태그할 수 있는 가족 목록을 입력칸 위에 보여줌 (글자를 더 치면 걸러짐)
function updateTagSuggest() {
  const input = document.getElementById("noteInput");
  const q = RULES_READY ? tagQuery(input) : null;
  if (q === null) {
    hideTagSuggest();
    return;
  }
  const used = noteTagsFromText(input.value);
  const names = TAG_PEOPLE.filter(function (n) {
    return n !== getUser() && n.indexOf(q.query) === 0 && used.indexOf(n) < 0;
  });
  const box = document.getElementById("tagSuggest");
  box.innerHTML = "";
  if (names.length === 0) {
    box.hidden = true;
    return;
  }
  names.forEach(function (n) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "option");
    btn.textContent = "@" + n;
    btn.onclick = function () {
      insertTag(n, q.start);
    };
    box.appendChild(btn);
  });
  box.hidden = false;
}

// 고른 이름을 "@이름 "으로 바꿔 넣음
function insertTag(name, start) {
  const input = document.getElementById("noteInput");
  const next = input.value.slice(0, start) + "@" + name + " " + input.value.slice(input.selectionStart);
  if (next.length > 50) {
    hideTagSuggest();
    return;
  }
  input.value = next;
  const pos = start + name.length + 2;
  input.focus();
  input.setSelectionRange(pos, pos);
  updateTagSuggest();
}

// 한줄평을 남긴 시각을 24시간 기준 "시:분"으로 (옛날 글은 시각이 없어 빈칸)
// 그 날짜가 아닌 다른 날에 남긴 글이면 "월/일"도 같이 보여줌
function formatNoteTime(createdAt, noteDate) {
  if (typeof createdAt !== "number" || createdAt < 1000000000000) {
    return "";
  }
  const d = new Date(createdAt);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const writtenDate = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
  const prefix = writtenDate === noteDate ? "" : (d.getMonth() + 1) + "/" + d.getDate() + " ";
  return " · " + prefix + hh + ":" + mm;
}

// 상세창의 한줄평 목록 그리기 (내가 쓴 글에만 ✏️ ✕ 표시)
function drawDetailNotes() {
  const list = document.getElementById("detailNote");
  list.innerHTML = "";

  if (notes.length === 0) {
    const li = document.createElement("li");
    li.className = "note-empty";
    li.textContent = (!notesLoaded && cloudConnected) ? "한줄평 불러오는 중이에요…" : "아직 한줄평이 없어요";
    list.appendChild(li);
    return;
  }

  const user = getUser();
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const li = document.createElement("li");

    const text = document.createElement("span");
    text.className = "note-text";
    text.appendChild(document.createTextNode("“"));
    n.text.split(TAG_SPLIT).forEach(function (part) {
      if (part === "") {
        return;
      }
      if (TAG_SPLIT.test(part)) {
        const tagEl = document.createElement("b");
        tagEl.className = "note-tag";
        tagEl.textContent = part;
        text.appendChild(tagEl);
      } else {
        text.appendChild(document.createTextNode(part));
      }
    });
    text.appendChild(document.createTextNode("” "));
    (n.tags || []).forEach(function (t) {
      if (n.text.indexOf("@" + t) < 0) {
        const tagEl = document.createElement("b");
        tagEl.className = "note-tag";
        tagEl.textContent = "@" + t + " ";
        text.appendChild(tagEl);
      }
    });
    const by = document.createElement("small");
    by.textContent = "— " + n.by + formatNoteTime(n.createdAt, n.date || currentDetailDate);
    text.appendChild(by);
    li.appendChild(text);

    // 한줄평 알림으로 열었으면 가장 최근 글을 강조하고 화면에 보이게 함
    if (highlightNewNote && i === notes.length - 1) {
      li.classList.add("note-new");
      highlightNewNote = false;
      setTimeout(function () {
        li.scrollIntoView({ block: "nearest" });
      }, 0);
    }

    if (user !== "" && n.by === user) {
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "icon-btn";
      editBtn.textContent = "✏️";
      editBtn.setAttribute("aria-label", "한줄평 수정");
      editBtn.onclick = function () {
        startEditNote(n.id);
      };
      li.appendChild(editBtn);

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn";
      delBtn.innerHTML = xIcon(14);
      delBtn.setAttribute("aria-label", "한줄평 삭제");
      delBtn.onclick = function () {
        deleteNote(n.id);
      };
      li.appendChild(delBtn);
    }

    list.appendChild(li);
  }
}

// ✏️ 수정: 입력칸에 기존 글을 채움
function startEditNote(id) {
  for (let i = 0; i < notes.length; i++) {
    if (notes[i].id === id) {
      editingNoteId = id;
      const input = document.getElementById("noteInput");
      input.value = notes[i].text;
      document.getElementById("noteSaveBtn").textContent = "수정 저장";
      document.getElementById("noteCancelBtn").hidden = false;
      input.focus();
      return;
    }
  }
}

// ✕ 삭제
function deleteNote(id) {
  if (!confirm("이 한줄평을 삭제할까요?")) {
    return;
  }
  if (editingNoteId === id) {
    resetNoteForm();
  }
  // 맨 처음 방식으로 쓴 글은 days 문서의 글을 비움
  const job = id === "legacy"
    ? window.cloud.saveDay(currentDetailDate, { note: "" })
    : window.cloud.removeNote(id);
  job.catch(function (err) {
    console.log("한줄평 삭제 실패", err);
    alert("삭제하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

// 한줄평 저장 (새로 쓰기 또는 수정 저장)
function saveNote() {
  const user = getUser();
  if (user === "") {
    openUserModal();
    return;
  }
  if (!cloudConnected) {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const text = document.getElementById("noteInput").value.trim().slice(0, 50);
  if (text === "") {
    return;
  }
  const tags = noteTagsFromText(text);

  let job;
  if (editingNoteId === "legacy") {
    // 맨 처음 방식의 글을 고치면 새 방식으로 옮겨 저장 (작성 순서는 맨 위 유지)
    const oldBy = days[currentDetailDate] ? days[currentDetailDate].noteBy : user;
    job = window.cloud.addNote(
      currentDetailDate,
      { text: text, by: oldBy || user, place: "산본집", createdAt: 1, tags: [] },
      []
    ).then(function () {
      return window.cloud.saveDay(currentDetailDate, { note: "" });
    });
  } else if (editingNoteId !== "") {
    // 태그가 있거나 원래 태그가 있던 글만 태그 항목을 같이 저장
    const old = notes.find(function (n) { return n.id === editingNoteId; });
    const hadTags = old && old.tags && old.tags.length > 0;
    job = window.cloud.updateNote(editingNoteId, text, tags.length > 0 || hadTags ? tags : null);
  } else {
    // 새 글을 넣으면 MAX_NOTES개를 넘는 만큼 오래된 것부터 지움
    // (옛날 방식 글은 개수에 넣지 않음)
    const real = notes.filter(function (n) {
      return n.id !== "legacy";
    });
    const overflow = real.length + 1 - MAX_NOTES;
    const deleteIds = [];
    for (let i = 0; i < overflow; i++) {
      deleteIds.push(real[i].id);
    }
    job = window.cloud.addNote(
      currentDetailDate,
      { text: text, by: user, place: viewPlace, createdAt: Date.now(), tags: tags },
      deleteIds
    );
  }

  job.catch(function (err) {
    console.log("한줄평 저장 실패", err);
    alert("저장하지 못했어요. 인터넷 연결을 확인해 주세요.\n(오류: " +
      (err.code || err.message || "알 수 없음") + ")");
  });
  resetNoteForm();
}

// 상세창 닫기
function closeDetail() {
  highlightNewNote = false;
  document.getElementById("detailModal").classList.add("hidden");
  if (window.cloud) {
    window.cloud.stopNotes();
    window.cloud.stopVideos();
  }
  dayVideos = [];
  videosLoaded = false;
}

// ===== 가족 위치 (한 달 그래프 + 날짜별 상세 + 일정 수정/삭제) =====

let locDate = "";
let locToastTimer = null;
const ICON_PEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
const ICON_TRASH = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg>';

// 가족 위치 창 열기 (date가 있으면 그 날짜, toastText가 있으면 안내 표시)
function openLoc(date, toastText) {
  locDate = date || todayString();
  document.getElementById("locToast").hidden = true;
  renderLoc();
  if (toastText) {
    showLocToast(toastText, null);
  }
  document.getElementById("locModal").classList.remove("hidden");
  document.querySelector("#locModal .modal-title button").focus();
}

function closeLoc() {
  document.getElementById("locModal").classList.add("hidden");
}

function shiftLoc(step) {
  locDate = shiftDate(locDate, step);
  renderLoc();
}

function goLocToday() {
  locDate = todayString();
  renderLoc();
}

// 아래쪽에 잠깐 보이는 안내 (undo가 있으면 "되돌리기" 버튼)
function showLocToast(text, undo) {
  // 일정 추가 창이 열려 있으면 그 창의 안내칸, 아니면 가족 위치 창의 안내칸
  const formOpen = !document.getElementById("formModal").classList.contains("hidden");
  const box = document.getElementById(formOpen ? "formToast" : "locToast");
  box.innerHTML = "";
  const span = document.createElement("span");
  span.textContent = text;
  box.appendChild(span);
  if (undo) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "되돌리기";
    btn.onclick = function () {
      box.hidden = true;
      undo().catch(function (e) {
        console.log("되돌리기 실패", e);
        alert("되돌리지 못했어요. 인터넷 연결을 확인해 주세요.");
      });
    };
    box.appendChild(btn);
  }
  box.hidden = false;
  clearTimeout(locToastTimer);
  locToastTimer = setTimeout(function () {
    box.hidden = true;
  }, 6000);
}

// 그 사람이 그 날짜에 적용받는 일정 / 없으면 앞으로 가장 가까운 일정
function nearSchedule(person, date) {
  for (let i = 0; i < schedules.length; i++) {
    const s = schedules[i];
    if (s.person === person && date >= s.startDate && date <= s.endDate) {
      return s;
    }
  }
  let best = null;
  for (let i = 0; i < schedules.length; i++) {
    const s = schedules[i];
    if (s.person === person && s.startDate > date && (best === null || s.startDate < best.startDate)) {
      best = s;
    }
  }
  return best;
}

// 앞으로 60일 안에 장소가 옮겨지는 첫 날 (없으면 null)
// 일정이 시작해서 옮기는 날은 그 시작일, 일정이 끝나 돌아가는 날은 일정의 마지막 날 (그날 오후에 옮김)
function nextChange(person, date) {
  const now = getPlace(person, date);
  for (let i = 1; i <= 60; i++) {
    const ds = shiftDate(date, i);
    const p = getPlace(person, ds);
    if (p !== now) {
      const s = scheduleOn(person, ds);
      return { date: s !== null && s.startDate === ds ? ds : shiftDate(ds, -1), place: p };
    }
  }
  return null;
}

// 같은 기간·장소를 함께 가는 일정들
function groupOf(sched) {
  return schedules.filter(function (s) {
    return s.place === sched.place && s.startDate === sched.startDate && s.endDate === sched.endDate;
  });
}

// ✏️ 수정: 일정 추가 창에 내용을 채워서 열기
function editGroup(sched) {
  const g = groupOf(sched);
  closeLoc();
  openForm({
    ids: g.map(function (s) { return s.id; }),
    people: g.map(function (s) { return s.person; }),
    place: sched.place,
    start: sched.startDate,
    end: sched.endDate
  });
}

// 🗑 삭제: 확인 창 없이 지우고, 되돌리기 안내를 보여줌
function deleteGroup(sched) {
  if (!window.cloud || getSavedCode() === "") {
    alert("아직 가족 코드로 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  const g = groupOf(sched);
  const items = g.map(function (s) {
    return { person: s.person, place: s.place, startDate: s.startDate, endDate: s.endDate };
  });
  const ids = g.map(function (s) { return s.id; });
  window.cloud.save(ids, []).then(function () {
    if (editingIds.some(function (id) { return ids.indexOf(id) >= 0; })) {
      openForm();
    }
    showLocToast("일정을 삭제했어요", function () {
      return window.cloud.save([], items);
    });
  }).catch(function (e) {
    console.log("삭제 실패", e);
    alert("삭제하지 못했어요. 인터넷 연결을 확인해 주세요.");
  });
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) {
    e.className = cls;
  }
  if (text !== undefined) {
    e.textContent = text;
  }
  return e;
}

// 가족 위치 창 그리기: 날짜 → 그래프 → 빈집 알림 → 상세 위치
function renderLoc() {
  const d = locDate;
  const isToday = (d === todayString());
  document.getElementById("locDateLabel").textContent = shortDay(d) + (isToday ? " · 오늘" : "");
  document.getElementById("locTodayBtn").hidden = isToday;

  // 그래프: 고른 날짜가 속한 달의 사람별 위치 + 산본집이 빈 날
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1;
  const n = new Date(y, m + 1, 0).getDate();
  document.getElementById("locMonthLabel").textContent =
    (m + 1) + "월 가족 위치 · 칸을 누르면 그날 상세 위치가 아래에 나와요";
  const g = document.getElementById("locGraph");
  g.style.gridTemplateColumns = "30px repeat(" + n + ", minmax(0, 1fr))";
  g.innerHTML = "";
  const today = todayString();
  g.appendChild(el("span", ""));
  for (let i = 1; i <= n; i++) {
    const ds = makeDateString(y, m, i);
    g.appendChild(el("span", "ax" + (ds === today ? " t" : ""), [1, 5, 10, 15, 20, 25, 30].indexOf(i) >= 0 ? String(i) : ""));
  }
  const cell = function (cls, ds, label) {
    const b = el("button", "loc-cell " + cls + (ds === d ? " sel" : ""));
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.onclick = function () {
      locDate = ds;
      renderLoc();
    };
    return b;
  };
  people.forEach(function (p) {
    g.appendChild(el("span", "tn", p));
    for (let i = 1; i <= n; i++) {
      const ds = makeDateString(y, m, i);
      const parts = getPlaces(p, ds);
      if (parts.length === 1) {
        g.appendChild(cell(PLACE_CLASS[parts[0]], ds, p + " " + shortDay(ds) + " " + PLACE_SHORT[parts[0]]));
      } else {
        // 이동하는 날: 왼쪽 반은 오전 장소, 오른쪽 반은 오후 장소
        const am = parts[0];
        const pm = parts[parts.length - 1];
        const c = cell("split", ds, p + " " + shortDay(ds) + " 오전 " + PLACE_SHORT[am] + ", 오후 " + PLACE_SHORT[pm]);
        c.style.background = "linear-gradient(90deg, var(--" + PLACE_CLASS[am] + ") 50%, var(--" + PLACE_CLASS[pm] + ") 50%)";
        g.appendChild(c);
      }
    }
  });
  g.appendChild(el("span", "tn", "빈집"));
  for (let i = 1; i <= n; i++) {
    const ds = makeDateString(y, m, i);
    const empty = !hasPersonAtHome(ds);
    g.appendChild(cell(empty ? "bad" : "none", ds, shortDay(ds) + (empty ? " 빈집" : "")));
  }

  // 빈집 알림
  const banner = document.getElementById("locBanner");
  const home = people.filter(function (p) {
    return getPlaces(p, d).indexOf("산본집") >= 0;
  });
  if (home.length > 0) {
    banner.className = "loc-banner ok";
    banner.textContent = "🏠 산본집에 " + home.join("·") + " 있어요";
  } else {
    banner.className = "loc-banner warn";
    banner.textContent = "🏠 산본집 빈집 " + getEmptyDays(d) + "일차";
  }

  // 상세 위치: 이름 | 다음 이동 | 수정·삭제 | 현재 장소
  const list = document.getElementById("locList");
  list.innerHTML = "";
  people.forEach(function (p) {
    const row = el("div", "loc-row");
    row.appendChild(el("span", "loc-chip", p));
    const nx = nextChange(p, d);
    row.appendChild(el("span", "loc-next", nx ? shortDay(nx.date) + "에 " + PLACE_TO[nx.place] : "당분간 그대로"));
    const near = nearSchedule(p, d);
    if (near) {
      const acts = el("div", "loc-acts");
      const edit = el("button", "");
      edit.type = "button";
      edit.innerHTML = ICON_PEN;
      edit.setAttribute("aria-label", p + " 일정 수정");
      edit.onclick = function () {
        editGroup(near);
      };
      const del = el("button", "del");
      del.type = "button";
      del.innerHTML = ICON_TRASH;
      del.setAttribute("aria-label", p + " 일정 삭제");
      del.onclick = function () {
        deleteGroup(near);
      };
      acts.appendChild(edit);
      acts.appendChild(del);
      row.appendChild(acts);
    } else {
      row.appendChild(el("span", ""));
    }
    const parts = getPlaces(p, d);
    if (parts.length === 1) {
      row.appendChild(el("span", "loc-badge " + PLACE_CLASS[parts[0]], PLACE_SHORT[parts[0]]));
    } else {
      // 이동하는 날: 위는 오전 장소, 아래는 오후 장소
      const stack = el("span", "loc-badges");
      stack.appendChild(el("span", "loc-badge " + PLACE_CLASS[parts[0]], PLACE_SHORT[parts[0]]));
      stack.appendChild(el("span", "loc-badge " + PLACE_CLASS[parts[parts.length - 1]], PLACE_SHORT[parts[parts.length - 1]]));
      row.appendChild(stack);
    }
    list.appendChild(row);
  });

  drawHistory(document.getElementById("locHistory"));
}

// ===== 일정 내역 (가족 위치·일정 추가 화면 아래): 지난 일정은 취소선, 줄마다 수정·삭제 =====

// 같은 기간·장소를 함께 가는 일정끼리 묶어서, 시작일이 늦은 것부터
function scheduleGroups() {
  const map = {};
  schedules.forEach(function (s) {
    const key = s.place + "|" + s.startDate + "|" + s.endDate;
    if (!map[key]) {
      map[key] = { place: s.place, startDate: s.startDate, endDate: s.endDate, items: [] };
    }
    map[key].items.push(s);
  });
  return Object.keys(map).map(function (k) {
    return map[k];
  }).sort(function (a, b) {
    return b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate);
  });
}

function drawHistory(box) {
  box.innerHTML = "";
  box.appendChild(el("span", "loc-lab", "일정 내역"));
  const groups = scheduleGroups();
  if (groups.length === 0) {
    box.appendChild(el("div", "hist-empty", "등록한 일정이 없어요"));
    return;
  }
  const today = todayString();
  groups.forEach(function (g) {
    const names = people.filter(function (p) {
      return g.items.some(function (s) { return s.person === p; });
    });
    const row = el("div", "hist-row" + (g.endDate < today ? " past" : ""));
    const body = el("div", "hist-body");
    const who = el("div", "hist-who");
    names.forEach(function (p) {
      who.appendChild(el("span", "hist-chip", p));
    });
    who.appendChild(el("span", "loc-badge " + PLACE_CLASS[g.place], PLACE_SHORT[g.place]));
    body.appendChild(who);
    body.appendChild(el("div", "hist-date",
      shortDay(g.startDate) + " ~ " + shortDay(g.endDate) + " · " + (daysBetween(g.startDate, g.endDate) + 1) + "일"));
    row.appendChild(body);

    const acts = el("div", "loc-acts");
    const edit = el("button", "");
    edit.type = "button";
    edit.innerHTML = ICON_PEN;
    edit.setAttribute("aria-label", names.join("·") + " 일정 수정");
    edit.onclick = function () {
      editGroup(g.items[0]);
    };
    const del = el("button", "del");
    del.type = "button";
    del.innerHTML = ICON_TRASH;
    del.setAttribute("aria-label", names.join("·") + " 일정 삭제");
    del.onclick = function () {
      deleteGroup(g.items[0]);
    };
    acts.appendChild(edit);
    acts.appendChild(del);
    row.appendChild(acts);
    box.appendChild(row);
  });
}

// ===== 시작 =====

// Esc 키로 열려 있는 창 닫기
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") {
    if (document.getElementById("photoViewer")) {
      closePhotoViewer();
      return;
    }
    closeForm();
    closeDetail();
    closeLoc();
    closeNotif();
    closeBug();
    closeNoticeList();
    closeAdmin();
    closeCodeModal();
    closeUserModal();
  }
});

document.getElementById("formModal").addEventListener("change", drawRangePicker);
["input", "click", "keyup"].forEach(function (ev) {
  document.getElementById("noteInput").addEventListener(ev, updateTagSuggest);
});
document.getElementById("noteInput").addEventListener("keydown", function (e) {
  // 추천 목록이 떠 있을 때 Enter는 첫 번째 사람을 고름
  const first = document.querySelector("#tagSuggest button");
  if (e.key === "Enter" && first && !document.getElementById("tagSuggest").hidden) {
    e.preventDefault();
    first.click();
  }
});
document.getElementById("noteInput").addEventListener("blur", function () {
  // 목록의 사람을 누르는 동안 먼저 닫히지 않게 조금 늦게 닫음
  setTimeout(hideTagSuggest, 200);
});
document.getElementById("photoInput").addEventListener("change", onPhotoChosen);
document.getElementById("cameraInput").addEventListener("change", onPhotoChosen);
document.getElementById("videoInput").addEventListener("change", onVideoChosen);
document.getElementById("trimStart").addEventListener("input", updateTrim);
// 고른 10초 구간만 반복해서 보여줌
document.getElementById("trimVideo").addEventListener("timeupdate", function () {
  const start = parseFloat(document.getElementById("trimStart").value) || 0;
  if (this.currentTime >= start + MAX_VIDEO_SEC) {
    this.currentTime = start;
  }
});

// 옛날에 이 브라우저에 저장했던 일정은 더 이상 쓰지 않아서 정리
try {
  localStorage.removeItem("catHouseSchedules");
} catch (e) {
  // 저장소를 못 쓰는 환경이면 그냥 넘어감
}

// 규칙을 게시하기 전에는 새 기능(송정 탭·송정 일정 입력)을 숨김
if (!RULES_READY) {
  document.getElementById("tabSong").hidden = true;
  document.querySelector('#place option[value="송정지구"]').remove();
}

// 일정이 비어 있는 상태로 달력을 먼저 그림 (이 사용자의 평소 위치 탭으로 시작)
applyMyPlaceTab();
drawCalendar();
drawBirthday();
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "visible") {
    drawBirthday();
  }
});

// 인터넷 저장소 연결이 준비되면 시작
if (window.cloud) {
  startSync();
} else {
  window.addEventListener("cloud-ready", startSync);
  // 10초가 지나도 준비가 안 되면 안내
  setTimeout(function () {
    if (!window.cloud) {
      setSync("error", "연결할 수 없어요. 인터넷을 확인해 주세요.");
    }
  }, 10000);
}
