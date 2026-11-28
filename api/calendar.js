import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://cuwxzwfhipsqbysmcqcr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_HPpWbTiTfchz0-gaqy96VQ_ghcsSlqM';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function formatIcsDateTime(dateStr, timeStr) {
  const cleanDate = dateStr.replace(/-/g, '');
  const [hh = '11', mm = '00'] = (timeStr || '11:00').split(':');
  return `${cleanDate}T${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`;
}

export default async function handler(req, res) {
  const { userId, minDate } = req.query;

  if (!userId) {
    return res.status(400).send('Missing userId');
  }

  const { data: emp } = await supabase
    .from('employees')
    .select('name')
    .eq('id', userId)
    .single();

  let query = supabase
    .from('shifts')
    .select('*')
    .eq('employee_id', userId)
    .order('shift_date', { ascending: true });

  if (minDate) {
    query = query.gte('shift_date', minDate);
  }

  const { data: shifts, error } = await query;

  if (error) {
    return res.status(500).send('Database error');
  }

  const staffName = emp?.name || 'Staff';
  const nowStamp =
    new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const events = (shifts || [])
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
        `DESCRIPTION:FIR Wok Work Shift for ${staffName}${roleNote}`,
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
    'X-WR-CALNAME:FIR Wok Schedule',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    events,
    'END:VCALENDAR',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="FIR_Wok_Schedule_${encodeURIComponent(staffName)}.ics"`
  );
  res.status(200).send(icsContent);
}
