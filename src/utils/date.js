import dayjs from 'dayjs'
export const today=()=>dayjs().format('YYYY-MM-DD')
export function streak(records,date=today()){const dates=new Set(records.map(r=>r.date));let n=0,d=dayjs(date);while(dates.has(d.format('YYYY-MM-DD'))){n++;d=d.subtract(1,'day')}return n}
export const todayPunch=(records,date=today())=>records.find(r=>r.date===date)
