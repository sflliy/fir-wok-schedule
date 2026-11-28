import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Calendar,
  CalendarPlus,
  Users,
  LogOut,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Shield,
  MessageSquare,
} from 'lucide-react';

// ==========================================
// Supabase 数据库配置（保持原有连接不变）
// ==========================================
const SUPABASE_URL = 'https://cuwxzwfhipsqbysmcqcr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_HPpWbTiTfchz0-gaqy96VQ_ghcsSlqM';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// 获取某天所在周的周一到周日日期列表
function getWeekDates(baseDate) {
  const d = new Date(baseDate);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d.setDate(diff));
  const dates = [];
  for (let i = 0; i < 7; i++) {
    const next = new Date(monday);
    next.setDate(monday.getDate() + i);
    const yyyy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, '0');
    const dd = String(next.getDate()).padStart(2, '0');
    dates.push({
      dateStr: `${yyyy}-${mm}-${dd}`,
      label: `${mm}/${dd}`,
      dayName: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][i],
      enDay: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i],
    });
  }
  return dates;
}

// 计算单班工时（小时）
function calcHours(start, end) {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (isNaN(sh) || isNaN(eh)) return 0;
  let diff = eh + em / 60 - (sh + sm / 60);
  if (diff < 0) diff += 24;
  return Math.round(diff * 10) / 10;
}

// 根据班次时段返回区分色块样式
function getShiftBadgeStyle(start, end, isMe) {
  if (isMe) {
    return 'bg-[#9E1412] text-[#FFFDF5] border-[#7D0E0C] shadow-sm';
  }
  const hours = calcHours(start, end);
  if (hours >= 8) {
    // 全天长班：暖金底砖红字
    return 'bg-[#FEF3C7] text-[#9E1412] border-[#F59E0B]/40';
  }
  if (start >= '16:00') {
    // 晚高峰班：清雅翠绿
    return 'bg-emerald-50 text-emerald-900 border-emerald-200';
  }
  // 下午/常规班：柔和暖橙
  return 'bg-orange-50 text-orange-900 border-orange-200';
}

// 格式化为 iCalendar (.ics) 本地时间格式 YYYYMMDDTHHMMSS
function formatIcsDateTime(dateStr, timeStr) {
  const cleanDate = dateStr.replace(/-/g, '');
  const [hh = '11', mm = '00'] = (timeStr || '11:00').split(':');
  return `${cleanDate}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('firwok_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [employees, setEmployees] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [selectedName, setSelectedName] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(true);
  const [logoError, setLogoError] = useState(false);

  const [weekBase, setWeekBase] = useState(new Date());
  const weekDates = getWeekDates(weekBase);

  const [editModal, setEditModal] = useState(null);
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('20:00');
  const [shiftNote, setShiftNote] = useState('');
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPin, setNewStaffPin] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('staff');

  const [copiedNotice, setCopiedNotice] = useState(false);
  const [calendarExported, setCalendarExported] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    const { data: empData, error: empErr } = await supabase
      .from('employees')
      .select('*')
      .order('created_at', { ascending: true });

    const { data: shiftData } = await supabase.from('shifts').select('*');

    if (empErr) {
      console.error('数据库连接错误:', empErr);
    }
    if (empData) {
      setEmployees(empData);
      if (empData.length > 0 && !selectedName) {
        setSelectedName(empData[0].name);
      }
    }
    if (shiftData) setShifts(shiftData);
    setLoading(false);
  }

  function handleLogin(e) {
    e.preventDefault();
    const user = employees.find(
      (emp) => emp.name === selectedName && emp.pin === pinInput
    );
    if (user) {
      setCurrentUser(user);
      localStorage.setItem('firwok_user', JSON.stringify(user));
      setPinInput('');
      setLoginError('');
    } else {
      setLoginError('PIN码错误，请重新输入 / Incorrect PIN');
    }
  }

  function handleLogout() {
    setCurrentUser(null);
    localStorage.removeItem('firwok_user');
  }

  function openShiftEditor(emp, dateObj, existingShift) {
    if (currentUser?.role !== 'admin') return;
    setEditModal({ emp, dateObj, existingShift });
    if (existingShift) {
      setStartTime(existingShift.start_time);
      setEndTime(existingShift.end_time);
      setShiftNote(existingShift.note || '');
    } else {
      setStartTime('11:00');
      setEndTime('20:00');
      setShiftNote('');
    }
  }

  async function saveShift(e) {
    e.preventDefault();
    const { emp, dateObj, existingShift } = editModal;
    if (existingShift) {
      await supabase
        .from('shifts')
        .update({ start_time: startTime, end_time: endTime, note: shiftNote })
        .eq('id', existingShift.id);
    } else {
      await supabase.from('shifts').insert([
        {
          employee_id: emp.id,
          shift_date: dateObj.dateStr,
          start_time: startTime,
          end_time: endTime,
          note: shiftNote,
        },
      ]);
    }
    setEditModal(null);
    fetchData();
  }

  async function deleteShift() {
    if (!editModal?.existingShift) return;
    await supabase.from('shifts').delete().eq('id', editModal.existingShift.id);
    setEditModal(null);
    fetchData();
  }

  async function addEmployee(e) {
    e.preventDefault();
    if (!newStaffName.trim() || newStaffPin.length < 4) return;
    await supabase.from('employees').insert([
      {
        name: newStaffName.trim(),
        pin: newStaffPin.trim(),
        role: newStaffRole,
      },
    ]);
    setNewStaffName('');
    setNewStaffPin('');
    fetchData();
  }

  async function removeEmployee(id) {
    if (!window.confirm('确定删除该员工及其所有排班记录吗？')) return;
    await supabase.from('employees').delete().eq('id', id);
    fetchData();
  }

  function shiftWeek(days) {
    const next = new Date(weekBase);
    next.setDate(next.getDate() + days);
    setWeekBase(next);
  }

  // 一键复制中英双语短信通知
  const handleCopySmsNotice = () => {
    const startStr = weekDates[0]?.dateStr || '';
    const endStr = weekDates[6]?.dateStr || '';
    const appUrl = window.location.origin;

    const text =
      `[FIR Wok] The schedule for ${startStr} to ${endStr} has been updated. Please log in with your 4-digit PIN to check your shifts:\n` +
      `${appUrl}\n\n` +
      `【FIR Wok】${startStr} 至 ${endStr} 排班表已更新，请点击链接使用个人4位PIN码登录查看班次：\n` +
      `${appUrl}`;

    navigator.clipboard.writeText(text);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  // 一键生成 .ics 日历文件，支持 Apple / Android 日历导入及浏览器引导
  const handleExportToCalendar = () => {
    if (!currentUser) return;
    const minDateStr = weekDates[0]?.dateStr || '2000-01-01';
    const myShifts = shifts
      .filter(
        (s) => s.employee_id === currentUser.id && s.shift_date >= minDateStr
      )
      .sort((a, b) => a.shift_date.localeCompare(b.shift_date));

    if (myShifts.length === 0) {
      alert(
        '当前周及之后暂无你的排班记录 / No upcoming shifts found to add to calendar.'
      );
      return;
    }

    const ua = navigator.userAgent.toLowerCase();
    // 检测是否在微信内置浏览器打开
    if (ua.includes('micromessenger')) {
      alert(
        '请点击右上角「...」选择「在默认浏览器中打开」，再点击同步日历。\nPlease open this page in Safari or Chrome to add shifts to your calendar.'
      );
      return;
    }

    const nowStamp =
      new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

    const events = myShifts
      .map((s) => {
        const dtStart = formatIcsDateTime(s.shift_date, s.start_time);
        const dtEnd = formatIcsDateTime(s.shift_date, s.end_time);
        const roleNote = s.note ? ` (${s.note})` : '';
        return [
          'BEGIN:VEVENT',
          `UID:firwok-${s.id}-${s.shift_date}@firwok.ca`,
          `DTSTAMP:${nowStamp}`,
          `DTSTART:${dtStart}`,
          `DTEND:${dtEnd}`,
          `SUMMARY:FIR Wok 排班 / Shift: ${s.start_time}-${s.end_time}${roleNote}`,
          'LOCATION:FIR Wok Chinese Cuisine, Chelmsford, ON',
          `DESCRIPTION:FIR Wok Work Shift for ${currentUser.name}${roleNote}`,
          'BEGIN:VALARM',
          'TRIGGER:-PT60M',
          'ACTION:DISPLAY',
          'DESCRIPTION:Reminder: FIR Wok shift starts in 1 hour',
          'END:VALARM',
          'END:VEVENT',
        ].join('\r\n');
      })
      .join('\r\n');

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FIR Wok Chinese Cuisine//Staff Schedule//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      events,
      'END:VCALENDAR',
    ].join('\r\n');

    const isIosChrome = /iphone|ipad/i.test(ua) && /crios/i.test(ua);
    const isIosSafari =
      /iphone|ipad/i.test(ua) && !/crios/i.test(ua) && /safari/i.test(ua);

    if (isIosSafari) {
      // iPhone Safari 直接唤醒系统日历导入弹窗
      const dataUri =
        'data:text/calendar;charset=utf-8,' + encodeURIComponent(icsContent);
      window.location.href = dataUri;
    } else {
      // Chrome / Android / 桌面端通过文件下载触发
      const blob = new Blob([icsContent], {
        type: 'text/calendar;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `FIR_Wok_Schedule_${currentUser.name}.ics`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    setCalendarExported(true);
    setTimeout(() => setCalendarExported(false), 3000);

    // 针对 iPhone 版 Chrome 给出一步引导提示
    if (isIosChrome) {
      setTimeout(() => {
        alert(
          '日历文件已下载！请点击屏幕底部的「OPEN IN...」，然后选择「日历 / Calendar」并点击「全部添加」。\n\nDownloaded! Tap "OPEN IN..." at the bottom of your screen, choose "Calendar", and tap "Add All".'
        );
      }, 400);
    }
  };

  // ==========================================
  // 登录页面（FIR Wok 暖金 + 深砖红品牌风格）
  // ==========================================
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-[#F4C427] via-[#F7D147] to-[#E5B014]">
        <div className="bg-[#FFFDF7] w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border-2 border-[#9E1412]/15">
          {/* 顶部品牌 Logo 横幅 */}
          <div className="bg-[#F4C427] pt-6 pb-4 px-6 flex flex-col items-center border-b border-[#9E1412]/15">
            {!logoError ? (
              <img
                src="/logo.jpg"
                alt="FIR Wok Chinese Cuisine"
                onError={() => setLogoError(true)}
                className="w-44 h-auto object-contain rounded-xl"
              />
            ) : (
              <div className="text-center py-2">
                <div className="text-3xl font-black tracking-tight text-[#9E1412]">
                  FIR WOK
                </div>
                <div className="text-xs font-bold text-[#9E1412]/80 tracking-widest uppercase mt-0.5">
                  Chinese Cuisine
                </div>
              </div>
            )}
          </div>

          <div className="p-6">
            <h1 className="text-lg font-extrabold text-center text-[#9E1412]">
              员工排班系统 · Staff Schedule
            </h1>
            <p className="text-xs text-stone-500 text-center mt-1 mb-5">
              请选择姓名并输入个人 4 位 PIN 码登录
            </p>

            {loading ? (
              <div className="text-center py-8 text-[#9E1412]/70 text-sm font-medium">
                正在连接云端排班表...
              </div>
            ) : employees.length === 0 ? (
              <div className="text-center py-4 text-red-700 text-xs bg-red-50 rounded-xl p-3 border border-red-200">
                未读取到员工名单，请检查数据库连接配置。
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    员工姓名 / Staff Name
                  </label>
                  <select
                    value={selectedName}
                    onChange={(e) => setSelectedName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-amber-50/60 border border-stone-300 rounded-xl text-stone-800 font-semibold focus:outline-none focus:ring-2 focus:ring-[#9E1412] focus:border-[#9E1412]"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.name}>
                        {emp.name} {emp.role === 'admin' ? '(经理/Admin)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    4位数字密码 / PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="请输入4位PIN码 / Enter PIN"
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-amber-50/60 border border-stone-300 rounded-xl text-center text-lg tracking-widest font-bold text-[#9E1412] focus:outline-none focus:ring-2 focus:ring-[#9E1412] focus:border-[#9E1412]"
                  />
                </div>

                {loginError && (
                  <p className="text-xs text-[#9E1412] font-semibold text-center bg-red-50 py-1.5 rounded-lg">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full py-3 bg-[#9E1412] hover:bg-[#7D0E0C] active:scale-[0.99] text-[#FFFDF5] font-bold rounded-xl shadow-md transition"
                >
                  登录查看排班 · Sign In
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const todayStr = new Date().toISOString().split('T')[0];

  // ==========================================
  // 排班主界面
  // ==========================================
  return (
    <div className="min-h-screen bg-[#FAF7EE] pb-12">
      {/* 顶部品牌导航栏（FIR Wok 暖金底 + 深砖红） */}
      <header className="bg-[#F4C427] border-b-2 border-[#9E1412]/20 sticky top-0 z-20 shadow-sm">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {!logoError ? (
              <img
                src="/logo.jpg"
                alt="FIR Wok"
                onError={() => setLogoError(true)}
                className="h-10 w-auto object-contain rounded-lg border border-[#9E1412]/15 bg-[#F4C427]"
              />
            ) : (
              <div className="px-2.5 py-1 bg-[#9E1412] text-[#F4C427] rounded-lg font-black text-sm tracking-tight">
                FIR WOK
              </div>
            )}
            <div>
              <h1 className="font-extrabold text-[#9E1412] text-sm sm:text-base leading-tight">
                FIR Wok 排班表
              </h1>
              <p className="text-xs text-[#7D0E0C]/85 font-medium">
                当前:{' '}
                <span className="font-extrabold underline decoration-[#9E1412]/40">
                  {currentUser.name}
                </span>
                {isAdmin && ' (管理员)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* 员工与管理员均可使用：一键导入 Apple / Android 日历 */}
            <button
              onClick={handleExportToCalendar}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#FFFDF7] hover:bg-amber-50 text-[#9E1412] border border-[#9E1412]/30 text-xs font-bold rounded-xl shadow-xs transition"
              title="将我的排班导入 Apple 或 Android 手机日历"
            >
              {calendarExported ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-emerald-800">已生成日历</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>同步日历 / Calendar</span>
                </>
              )}
            </button>

            {/* 仅管理员可见：一键复制中英双语通知 */}
            {isAdmin && (
              <button
                onClick={handleCopySmsNotice}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#9E1412] hover:bg-[#7D0E0C] text-[#FFFDF5] text-xs font-bold rounded-xl shadow-xs transition"
              >
                {copiedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#F4C427]" />
                    <span>已复制 / Copied</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-3.5 h-3.5 text-[#F4C427]" />
                    <span>复制通知 / Copy SMS</span>
                  </>
                )}
              </button>
            )}

            {/* 仅管理员可见：管理员工 */}
            {isAdmin && (
              <button
                onClick={() => setShowStaffModal(true)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-stone-800 hover:bg-stone-900 text-white text-xs font-bold rounded-xl transition"
              >
                <Users className="w-3.5 h-3.5" />
                <span>管理员工</span>
              </button>
            )}

            <button
              onClick={handleLogout}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-[#9E1412]/10 hover:bg-[#9E1412]/20 text-[#9E1412] font-bold text-xs rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>退出</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-4">
        {/* 周次切换控制栏 */}
        <div className="bg-white p-3 rounded-2xl border border-amber-200/80 mb-4 flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => shiftWeek(-7)}
              className="p-2 hover:bg-amber-50 text-stone-700 rounded-xl border border-stone-200 transition"
              title="上一周"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setWeekBase(new Date())}
              className="px-3.5 py-1.5 text-xs font-bold bg-[#F4C427]/30 text-[#9E1412] border border-[#F4C427] rounded-xl hover:bg-[#F4C427]/50 transition"
            >
              回到本周
            </button>
            <button
              onClick={() => shiftWeek(7)}
              className="p-2 hover:bg-amber-50 text-stone-700 rounded-xl border border-stone-200 transition"
              title="下一周"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-sm font-extrabold text-[#9E1412] tracking-wide">
            {weekDates[0].dateStr} 至 {weekDates[6].dateStr}
          </div>

          <div className="text-xs text-stone-500 font-medium">
            {isAdmin
              ? '💡 点击格子排班 · 顶部可复制双语短信'
              : '💡 深红高亮为你本人班次 · 点顶部可导入手机日历'}
          </div>
        </div>

        {/* 排班主表格 */}
        <div className="bg-white rounded-2xl border border-amber-200/80 shadow-sm overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-amber-50/90 border-b border-amber-200/80 text-xs text-stone-700">
                <th className="py-3 px-3 text-left font-extrabold sticky left-0 bg-amber-50 z-10 w-32 border-r border-amber-200/80 text-[#9E1412]">
                  员工 / 周工时
                </th>
                {weekDates.map((d) => (
                  <th
                    key={d.dateStr}
                    className={`py-2.5 px-2 text-center border-r border-amber-200/60 last:border-r-0 ${
                      d.dateStr === todayStr
                        ? 'bg-[#F4C427]/40 text-[#9E1412]'
                        : ''
                    }`}
                  >
                    <div className="font-extrabold">
                      {d.dayName}{' '}
                      <span className="font-semibold opacity-75">
                        {d.enDay}
                      </span>
                    </div>
                    <div className="text-[11px] mt-0.5 font-medium">
                      {d.label}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200/80 text-sm">
              {employees.map((emp) => {
                const isMe = emp.id === currentUser.id;
                let totalHours = 0;
                weekDates.forEach((d) => {
                  const s = shifts.find(
                    (item) =>
                      item.employee_id === emp.id &&
                      item.shift_date === d.dateStr
                  );
                  if (s) totalHours += calcHours(s.start_time, s.end_time);
                });

                return (
                  <tr
                    key={emp.id}
                    className={isMe ? 'bg-amber-50/70' : 'hover:bg-stone-50/80'}
                  >
                    <td
                      className={`py-3 px-3 sticky left-0 z-10 border-r border-amber-200/70 ${
                        isMe ? 'bg-amber-100/80' : 'bg-white'
                      }`}
                    >
                      <div className="font-extrabold text-stone-800 flex items-center gap-1">
                        {emp.name}
                        {emp.role === 'admin' && (
                          <Shield className="w-3.5 h-3.5 text-[#9E1412]" />
                        )}
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        本周:{' '}
                        <span className="font-bold text-[#9E1412]">
                          {Math.round(totalHours * 10) / 10}h
                        </span>
                      </div>
                    </td>

                    {weekDates.map((d) => {
                      const shift = shifts.find(
                        (s) =>
                          s.employee_id === emp.id && s.shift_date === d.dateStr
                      );
                      return (
                        <td
                          key={d.dateStr}
                          onClick={() => openShiftEditor(emp, d, shift)}
                          className={`p-1.5 text-center border-r border-stone-200/60 last:border-r-0 align-middle transition ${
                            isAdmin
                              ? 'cursor-pointer hover:bg-[#F4C427]/25'
                              : ''
                          } ${d.dateStr === todayStr ? 'bg-amber-50/40' : ''}`}
                        >
                          {shift ? (
                            <div
                              className={`py-1.5 px-1.5 rounded-xl border text-xs transition ${getShiftBadgeStyle(
                                shift.start_time,
                                shift.end_time,
                                isMe
                              )}`}
                            >
                              <div className="font-extrabold tracking-tight">
                                {shift.start_time} - {shift.end_time}
                              </div>
                              {shift.note && (
                                <div
                                  className={`text-[10px] mt-0.5 truncate font-medium ${
                                    isMe ? 'text-[#F4C427]' : 'opacity-80'
                                  }`}
                                >
                                  {shift.note}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="h-10 flex items-center justify-center text-stone-300 text-xs font-bold">
                              {isAdmin ? '+' : '-'}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      {/* 排班编辑弹窗 */}
      {editModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 shadow-2xl border border-amber-200">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-extrabold text-[#9E1412] text-base">
                排班设置：{editModal.emp.name}
              </h3>
              <button
                onClick={() => setEditModal(null)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-stone-500 font-medium mb-4">
              日期：{editModal.dateObj.dateStr} ({editModal.dateObj.dayName})
            </p>

            <div className="mb-4">
              <div className="text-xs font-bold text-stone-600 mb-1.5">
                快捷选择常用班次：
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('11:00');
                    setEndTime('20:00');
                  }}
                  className="py-2 px-2 bg-amber-50 hover:bg-[#F4C427]/40 text-[#9E1412] border border-amber-200 rounded-xl font-bold transition"
                >
                  全天 11:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('14:00');
                    setEndTime('20:00');
                  }}
                  className="py-2 px-2 bg-amber-50 hover:bg-[#F4C427]/40 text-[#9E1412] border border-amber-200 rounded-xl font-bold transition"
                >
                  晚班1 14:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('16:00');
                    setEndTime('20:00');
                  }}
                  className="py-2 px-2 bg-amber-50 hover:bg-[#F4C427]/40 text-[#9E1412] border border-amber-200 rounded-xl font-bold transition"
                >
                  晚班2 16:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('16:00');
                    setEndTime('19:00');
                  }}
                  className="py-2 px-2 bg-amber-50 hover:bg-[#F4C427]/40 text-[#9E1412] border border-amber-200 rounded-xl font-bold transition"
                >
                  晚班3 16:00-19:00
                </button>
              </div>
            </div>

            <form onSubmit={saveShift} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    上班时间
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-bold text-stone-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 mb-1">
                    下班时间
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm font-bold text-stone-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1">
                  岗位/备注（可选，如：炒锅/前台）
                </label>
                <input
                  type="text"
                  placeholder="例如：Front / Kitchen"
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                {editModal.existingShift && (
                  <button
                    type="button"
                    onClick={deleteShift}
                    className="px-3.5 py-2.5 bg-red-50 text-red-700 hover:bg-red-100 rounded-xl text-sm font-bold flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#9E1412] hover:bg-[#7D0E0C] text-white font-bold rounded-xl text-sm shadow-md transition"
                >
                  保存排班
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 员工管理弹窗 */}
      {showStaffModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl w-full max-w-md p-5 shadow-2xl max-h-[85vh] overflow-y-auto border border-amber-200">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-extrabold text-[#9E1412]">
                员工名单与 PIN 码管理
              </h3>
              <button
                onClick={() => setShowStaffModal(false)}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={addEmployee}
              className="bg-amber-50/70 p-3.5 rounded-2xl border border-amber-200 mb-4 space-y-2.5"
            >
              <div className="text-xs font-extrabold text-[#9E1412]">
                添加新员工
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="员工姓名 (如: SEN)"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  required
                  className="px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="4位数字PIN (如: 2580)"
                  value={newStaffPin}
                  onChange={(e) => setNewStaffPin(e.target.value)}
                  required
                  className="px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  className="px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs font-medium"
                >
                  <option value="staff">普通员工 (仅查看)</option>
                  <option value="admin">管理员 (可排班)</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#9E1412] text-white text-xs font-bold rounded-xl hover:bg-[#7D0E0C] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {employees.map((emp) => (
                <div
                  key={emp.id}
                  className="flex items-center justify-between p-3 border border-stone-200 rounded-2xl hover:border-amber-300 transition"
                >
                  <div>
                    <div className="font-bold text-sm text-stone-800">
                      {emp.name}
                      {emp.role === 'admin' && (
                        <span className="ml-1.5 text-[10px] bg-[#F4C427]/40 text-[#9E1412] font-bold px-2 py-0.5 rounded-full">
                          管理员
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      登录 PIN 码:{' '}
                      <span className="font-mono font-bold text-stone-800">
                        {emp.pin}
                      </span>
                    </div>
                  </div>
                  {emp.id !== currentUser.id && (
                    <button
                      onClick={() => removeEmployee(emp.id)}
                      className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg"
                      title="删除员工"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
