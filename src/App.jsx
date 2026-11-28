import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Calendar,
  Clock,
  Users,
  LogOut,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Check,
  X,
  Shield,
} from 'lucide-react';

// ==========================================
// 1. 请把你的 Supabase Key 填在下面第 8 行的引号里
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
      setLoginError('PIN码错误，请重新输入');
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
  const [copiedNotice, setCopiedNotice] = useState(false);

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
  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-100">
        <div className="bg-white w-full max-w-sm rounded-2xl shadow-lg p-6 border border-slate-200">
          <div className="flex items-center justify-center w-12 h-12 bg-amber-500 text-white rounded-xl mx-auto mb-4">
            <Calendar className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-center text-slate-800">
            FIR Wok 排班系统
          </h1>
          <p className="text-sm text-slate-500 text-center mt-1 mb-6">
            选择姓名并输入4位PIN码登录
          </p>

          {loading ? (
            <div className="text-center py-8 text-slate-400">
              正在连接云端排班表...
            </div>
          ) : employees.length === 0 ? (
            <div className="text-center py-4 text-red-500 text-sm bg-red-50 rounded-lg p-3">
              未读取到员工名单，请检查代码顶部的 SUPABASE_KEY 是否粘贴正确。
            </div>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  员工姓名 / Staff Name
                </label>
                <select
                  value={selectedName}
                  onChange={(e) => setSelectedName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.name}>
                      {emp.name} {emp.role === 'admin' ? '(经理/Admin)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  4位数字密码 / PIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="请输入4位PIN码 / Enter 4-digit PIN"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-center text-lg tracking-widest font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {loginError && (
                <p className="text-xs text-red-500 text-center">{loginError}</p>
              )}

              <button
                type="submit"
                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-xl shadow transition"
              >
                登录查看排班
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const isAdmin = currentUser.role === 'admin';
  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-amber-500 text-white rounded-lg flex items-center justify-center font-bold">
              FW
            </div>
            <div>
              <h1 className="font-bold text-slate-800 text-sm sm:text-base leading-tight">
                FIR Wok 排班表
              </h1>
              <p className="text-xs text-slate-500">
                当前:{' '}
                <span className="font-semibold text-amber-600">
                  {currentUser.name}
                </span>
                {isAdmin && ' (管理员可编辑)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                onClick={handleCopySmsNotice}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-white text-xs font-medium rounded-lg hover:bg-amber-600 transition"
              >
                {copiedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>已复制 / Copied</span>
                  </>
                ) : (
                  <span>复制通知 / Copy SMS</span>
                )}
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => setShowStaffModal(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 text-white text-xs font-medium rounded-lg hover:bg-slate-700"
              >
                <Users className="w-3.5 h-3.5" />
                <span>管理员工</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 px-2.5 py-1.5 text-slate-500 hover:text-slate-800 text-xs border border-slate-200 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>退出</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-4 pt-4">
        <div className="bg-white p-3 rounded-xl border border-slate-200 mb-4 flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-1">
            <button
              onClick={() => shiftWeek(-7)}
              className="p-2 hover:bg-slate-100 rounded-lg border border-slate-200"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setWeekBase(new Date())}
              className="px-3 py-1.5 text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100"
            >
              回到本周
            </button>
            <button
              onClick={() => shiftWeek(7)}
              className="p-2 hover:bg-slate-100 rounded-lg border border-slate-200"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-sm font-bold text-slate-700">
            {weekDates[0].dateStr} 至 {weekDates[6].dateStr}
          </div>

          <div className="text-xs text-slate-400">
            {isAdmin
              ? '💡 点击任意空格即可排班或修改'
              : '💡 黄色高亮为你本人的排班'}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-xs text-slate-600">
                <th className="py-3 px-3 text-left font-bold sticky left-0 bg-slate-100 z-10 w-28 border-r border-slate-200">
                  员工 / 合计工时
                </th>
                {weekDates.map((d) => (
                  <th
                    key={d.dateStr}
                    className={`py-2.5 px-2 text-center border-r border-slate-200 last:border-r-0 ${
                      d.dateStr === todayStr
                        ? 'bg-amber-100/70 text-amber-800'
                        : ''
                    }`}
                  >
                    <div className="font-bold">
                      {d.dayName}{' '}
                      <span className="font-normal opacity-75">{d.enDay}</span>
                    </div>
                    <div className="text-[11px] mt-0.5">{d.label}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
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
                    className={isMe ? 'bg-amber-50/60' : 'hover:bg-slate-50'}
                  >
                    <td
                      className={`py-3 px-3 sticky left-0 z-10 border-r border-slate-200 ${
                        isMe ? 'bg-amber-50' : 'bg-white'
                      }`}
                    >
                      <div className="font-bold text-slate-800 flex items-center gap-1">
                        {emp.name}
                        {emp.role === 'admin' && (
                          <Shield className="w-3 h-3 text-amber-500" />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        本周:{' '}
                        <span className="font-semibold text-slate-700">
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
                          className={`p-1.5 text-center border-r border-slate-200 last:border-r-0 align-middle transition ${
                            isAdmin
                              ? 'cursor-pointer hover:bg-amber-100/50'
                              : ''
                          } ${d.dateStr === todayStr ? 'bg-amber-50/30' : ''}`}
                        >
                          {shift ? (
                            <div
                              className={`py-1.5 px-1 rounded-lg border text-xs ${
                                isMe
                                  ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                                  : 'bg-blue-50 text-blue-900 border-blue-200'
                              }`}
                            >
                              <div className="font-bold tracking-tight">
                                {shift.start_time} - {shift.end_time}
                              </div>
                              {shift.note && (
                                <div
                                  className={`text-[10px] mt-0.5 truncate ${
                                    isMe ? 'text-amber-100' : 'text-blue-600'
                                  }`}
                                >
                                  {shift.note}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="h-10 flex items-center justify-center text-slate-300 text-xs">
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

      {editModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-xl">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-bold text-slate-800">
                排班设置：{editModal.emp.name}
              </h3>
              <button
                onClick={() => setEditModal(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              日期：{editModal.dateObj.dateStr} ({editModal.dateObj.dayName})
            </p>

            <div className="mb-4">
              <div className="text-xs text-slate-500 mb-1.5">
                快捷选择常用班次：
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('11:00');
                    setEndTime('20:00');
                  }}
                  className="py-1.5 px-2 bg-slate-100 hover:bg-amber-100 rounded-lg font-medium"
                >
                  全天 11:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('14:00');
                    setEndTime('20:00');
                  }}
                  className="py-1.5 px-2 bg-slate-100 hover:bg-amber-100 rounded-lg font-medium"
                >
                  晚班1 14:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('16:00');
                    setEndTime('20:00');
                  }}
                  className="py-1.5 px-2 bg-slate-100 hover:bg-amber-100 rounded-lg font-medium"
                >
                  晚班2 16:00-20:00
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStartTime('16:00');
                    setEndTime('19:00');
                  }}
                  className="py-1.5 px-2 bg-slate-100 hover:bg-amber-100 rounded-lg font-medium"
                >
                  晚班3 16:00-19:00
                </button>
              </div>
            </div>

            <form onSubmit={saveShift} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    上班时间
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">
                    下班时间
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  岗位/备注（可选，如：炒锅/前台）
                </label>
                <input
                  type="text"
                  placeholder="例如：Front / Kitchen"
                  value={shiftNote}
                  onChange={(e) => setShiftNote(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                {editModal.existingShift && (
                  <button
                    type="button"
                    onClick={deleteShift}
                    className="px-3 py-2.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl text-sm font-medium flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-xl text-sm shadow"
                >
                  保存排班
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showStaffModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-slate-800">员工名单与PIN码管理</h3>
              <button
                onClick={() => setShowStaffModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={addEmployee}
              className="bg-slate-50 p-3 rounded-xl border border-slate-200 mb-4 space-y-2.5"
            >
              <div className="text-xs font-bold text-slate-700">添加新员工</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="员工姓名 (如: SEN)"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  required
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="4位数字PIN (如: 2580)"
                  value={newStaffPin}
                  onChange={(e) => setNewStaffPin(e.target.value)}
                  required
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                >
                  <option value="staff">普通员工 (仅查看)</option>
                  <option value="admin">管理员 (可排班)</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-800 text-white text-xs font-semibold rounded-lg hover:bg-slate-700 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> 添加
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {employees.map((emp) => (
                <div
                  key={emp.id}
                  className="flex items-center justify-between p-2.5 border border-slate-200 rounded-xl"
                >
                  <div>
                    <div className="font-bold text-sm text-slate-800">
                      {emp.name}
                      {emp.role === 'admin' && (
                        <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                          管理员
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      登录 PIN 码:{' '}
                      <span className="font-mono font-bold">{emp.pin}</span>
                    </div>
                  </div>
                  {emp.id !== currentUser.id && (
                    <button
                      onClick={() => removeEmployee(emp.id)}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg"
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
