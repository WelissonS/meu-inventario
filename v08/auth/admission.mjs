// Authentication-only admission. No AI generation or inventory writes.
// Fixed-size global counters (four rows), reset by UTC minute/day.
// Require a Cloudflare-managed edge rate limiter before touching D1.
export const admissionSchema = 'CREATE TABLE IF NOT EXISTS v08_auth_rate (action TEXT PRIMARY KEY CHECK(action IN (\'challenge\',\'exchange\',\'status\',\'logout\')), minute_slot INTEGER NOT NULL, minute_count INTEGER NOT NULL, day_slot INTEGER NOT NULL, day_count INTEGER NOT NULL);';
export const admissionSQL = "INSERT INTO v08_auth_rate (action, minute_slot, minute_count, day_slot, day_count)\nVALUES (?, ?, 1, ?, 1)\nON CONFLICT(action) DO UPDATE SET\n minute_slot=excluded.minute_slot,\n minute_count=CASE WHEN minute_slot=excluded.minute_slot THEN minute_count+1 ELSE 1 END,\n day_slot=excluded.day_slot,\n day_count=CASE WHEN day_slot=excluded.day_slot THEN day_count+1 ELSE 1 END\nWHERE excluded.minute_slot>=minute_slot AND excluded.day_slot>=day_slot\n AND (minute_slot<excluded.minute_slot OR minute_count<?)\n AND (day_slot<excluded.day_slot OR day_count<?)";
export function createAuthAdmission({db,edgeLimiter,now=()=>Date.now()}) {
  const limits=Object.freeze({challenge:[8,100],exchange:[8,100],status:[30,500],logout:[12,100]});
  return async ({request,action})=>{
    if(!Object.hasOwn(limits,action)||typeof edgeLimiter?.limit!=='function'||!db)return false;
    const ip=request.headers.get('CF-Connecting-IP');
    if(typeof ip!=='string'||!ip||ip.length>64||!/^[0-9a-fA-F:.]+$/.test(ip))return false;
    // Only mount on a Cloudflare edge entrypoint where the platform sets this header.
    // The edge limiter is approximate and location-local; the database cap is global.
    if((await edgeLimiter.limit({key:'native-auth:'+action+':'+ip}))?.success!==true)return false;
    const t=now();if(!Number.isSafeInteger(t)||t<0)return false;
    const [minuteMax,dayMax]=limits[action];
    const r=await db.prepare(admissionSQL).bind(action,Math.floor(t/60000),Math.floor(t/86400000),minuteMax,dayMax).run();
    return r?.success===true&&r.meta?.changes===1;
  };
}
