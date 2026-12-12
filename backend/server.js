import express from 'express';
import cors from 'cors';
import initSqlJs from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'..');
const dataDir=process.env.DATA_DIR?path.resolve(process.env.DATA_DIR):path.join(root,'storage');
const imageDir=path.join(dataDir,'images');
fs.mkdirSync(imageDir,{recursive:true});
const DB_FILE=path.join(dataDir,'smarttrap.sqlite');
const SQL=await initSqlJs();
const db=fs.existsSync(DB_FILE)?new SQL.Database(new Uint8Array(fs.readFileSync(DB_FILE))):new SQL.Database();
db.run(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS telemetry(id INTEGER PRIMARY KEY AUTOINCREMENT,device_id TEXT NOT NULL,record_id INTEGER NOT NULL,timestamp TEXT NOT NULL,temperature REAL,humidity REAL,battery_voltage REAL,battery_current REAL,power REAL,energy_wh REAL,wifi_status TEXT NOT NULL,camera_status TEXT NOT NULL,flags TEXT NOT NULL DEFAULT '[]',UNIQUE(device_id,record_id));
CREATE TABLE IF NOT EXISTS images(id INTEGER PRIMARY KEY AUTOINCREMENT,device_id TEXT NOT NULL,image_id TEXT NOT NULL,timestamp TEXT NOT NULL,file_name TEXT NOT NULL,fly_count INTEGER,confidence REAL,source TEXT NOT NULL DEFAULT 'simulation',UNIQUE(device_id,image_id));
CREATE TABLE IF NOT EXISTS commands(id INTEGER PRIMARY KEY AUTOINCREMENT,device_id TEXT NOT NULL,command TEXT NOT NULL,value TEXT,status TEXT NOT NULL DEFAULT 'queued',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,detail TEXT);
CREATE TABLE IF NOT EXISTS device_state(device_id TEXT PRIMARY KEY,camera_status TEXT NOT NULL DEFAULT 'online',wifi_status TEXT NOT NULL DEFAULT 'connected',sensor_interval INTEGER NOT NULL DEFAULT 5,last_seen TEXT);
`);
function persist(){fs.writeFileSync(DB_FILE,Buffer.from(db.export()));}
function query(sql,params=[]){const s=db.prepare(sql);s.bind(params);const a=[];while(s.step())a.push(s.getAsObject());s.free();return a;}
function exec(sql,params=[]){db.run(sql,params);persist();return db.getRowsModified();}
function parseTelemetry(r){return {device_id:r.device_id,record_id:r.record_id,timestamp:r.timestamp,environment:{temperature:r.temperature,humidity:r.humidity},power:{battery_voltage:r.battery_voltage,battery_current:r.battery_current,power:r.power,energy_wh:r.energy_wh},camera:{status:r.camera_status},wifi_status:r.wifi_status,flags:JSON.parse(r.flags||'[]')};}
const app=express();
app.use(cors());app.use(express.json({limit:'2mb'}));
const ADMIN_KEY=process.env.ADMIN_KEY||'';
const DEVICE_TOKEN=process.env.DEVICE_TOKEN||'';
function requireAdmin(req,res,next){if(!ADMIN_KEY)return next();if(req.get('x-admin-key')!==ADMIN_KEY)return res.status(401).json({ok:false,error:'Cần mã quản trị hợp lệ để điều khiển hệ thống'});next();}
function requireDevice(req,res,next){if(!DEVICE_TOKEN)return next();if(req.get('x-device-token')!==DEVICE_TOKEN)return res.status(401).json({ok:false,error:'Unauthorized device'});next();}
app.use('/images',express.static(imageDir,{fallthrough:false,maxAge:'1h'}));
app.get('/',(_q,s)=>s.json({service:'SmartTrap API',version:'2.0.0',status:'ok'}));
app.get('/api/health',(_q,s)=>s.json({status:'ok',mode:'simulation',database:'SQLite (sql.js/WASM)',version:'2.0.0'}));
app.post('/api/v1/telemetry',requireDevice,(req,res)=>{
 const r=req.body||{}; if(!r.device_id||!Number.isInteger(Number(r.record_id))||!r.timestamp||!r.environment||!r.power)return res.status(400).json({ok:false,error:'Missing required telemetry fields'});
 const n=x=>Number.isFinite(Number(x))?Number(x):null; const flags=Array.isArray(r.flags)?r.flags:[];
 try{exec(`INSERT INTO telemetry(device_id,record_id,timestamp,temperature,humidity,battery_voltage,battery_current,power,energy_wh,wifi_status,camera_status,flags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,[r.device_id,Number(r.record_id),r.timestamp,n(r.environment.temperature),n(r.environment.humidity),n(r.power.battery_voltage),n(r.power.battery_current),n(r.power.power),n(r.power.energy_wh),r.wifi_status||'connected',r.camera_status||r.camera?.status||'online',JSON.stringify(flags)]);
 exec(`INSERT INTO device_state(device_id,camera_status,wifi_status,sensor_interval,last_seen) VALUES(?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET camera_status=excluded.camera_status,wifi_status=excluded.wifi_status,sensor_interval=excluded.sensor_interval,last_seen=excluded.last_seen`,[r.device_id,r.camera_status||r.camera?.status||'online',r.wifi_status||'connected',Number(r.sensor_interval)||5,r.timestamp]);
 res.json({ok:true,record_id:Number(r.record_id)});
 }catch(e){if(String(e).includes('UNIQUE'))return res.json({ok:true,duplicate:true,record_id:Number(r.record_id)});console.error(e);res.status(500).json({ok:false,error:'Could not save telemetry'});}
});
app.get('/api/v1/telemetry',(req,res)=>{const limit=Math.min(100000,Math.max(1,Number(req.query.limit)||500));const rows=query('SELECT * FROM telemetry ORDER BY id DESC LIMIT ?',[limit]).reverse();res.setHeader('X-Total-Count',String(query('SELECT COUNT(*) count FROM telemetry')[0].count));res.json(rows.map(parseTelemetry));});
// Backward-compatible endpoint used by the first prototype.
app.post('/api/v1/records',requireDevice,(req,res)=>{const r=req.body||{};req.body={...r,camera_status:r.camera_status||r.camera?.status||'online'};const n=x=>Number.isFinite(Number(x))?Number(x):null;if(!r.device_id||!Number.isInteger(Number(r.record_id))||!r.timestamp||!r.environment||!r.power)return res.status(400).json({ok:false,error:'Missing fields'});try{exec('INSERT INTO telemetry(device_id,record_id,timestamp,temperature,humidity,battery_voltage,battery_current,power,energy_wh,wifi_status,camera_status,flags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',[r.device_id,Number(r.record_id),r.timestamp,n(r.environment.temperature),n(r.environment.humidity),n(r.power.battery_voltage),n(r.power.battery_current),n(r.power.power),n(r.power.energy_wh),r.wifi_status||'connected',req.body.camera_status,JSON.stringify(r.flags||[])]);res.json({ok:true,record_id:Number(r.record_id)});}catch(e){if(String(e).includes('UNIQUE'))return res.json({ok:true,duplicate:true});res.status(500).json({ok:false,error:e.message});}});
app.get('/api/v1/records',(req,res)=>{const limit=Math.min(100000,Math.max(1,Number(req.query.limit)||500));res.json(query('SELECT * FROM telemetry ORDER BY id DESC LIMIT ?',[limit]).reverse().map(parseTelemetry));});
app.post('/api/v1/images',requireDevice,(req,res)=>{const r=req.body||{};if(!r.device_id||!r.image_id||!r.timestamp||!r.file_name)return res.status(400).json({ok:false,error:'Missing image event fields'});if(path.basename(r.file_name)!==r.file_name||!/^SIM_[A-Za-z0-9_.-]+\.svg$/.test(r.file_name))return res.status(400).json({ok:false,error:'Invalid image filename'});if(!fs.existsSync(path.join(imageDir,r.file_name)))return res.status(404).json({ok:false,error:'Image file not found in storage/images'});try{exec('INSERT INTO images(device_id,image_id,timestamp,file_name,fly_count,confidence,source) VALUES(?,?,?,?,?,?,?)',[r.device_id,r.image_id,r.timestamp,r.file_name,Number.isFinite(Number(r.fly_count))?Number(r.fly_count):null,Number.isFinite(Number(r.confidence))?Number(r.confidence):null,r.source||'simulation']);res.json({ok:true,image_id:r.image_id});}catch(e){if(String(e).includes('UNIQUE'))return res.json({ok:true,duplicate:true});res.status(500).json({ok:false,error:e.message});}});
app.get('/api/v1/images',(req,res)=>{const limit=Math.min(20000,Math.max(1,Number(req.query.limit)||200));const rows=query('SELECT * FROM images ORDER BY id DESC LIMIT ?',[limit]);res.json(rows.map(x=>({...x,url:`/images/${encodeURIComponent(x.file_name)}`})));});
app.get('/api/v1/summary',(_q,res)=>{const t=query('SELECT COUNT(*) count,AVG(temperature) avg_temp,AVG(humidity) avg_humidity,AVG(battery_voltage) avg_voltage,MAX(timestamp) last_seen FROM telemetry')[0];const i=query('SELECT COUNT(*) count,AVG(fly_count) avg_flies,MAX(timestamp) last_image FROM images')[0];res.json({...t,telemetry_count:t.count,image_count:i.count,avg_flies:i.avg_flies,last_image:i.last_image});});
app.post('/api/v1/state',requireDevice,(req,res)=>{const r=req.body||{};if(!r.device_id)return res.status(400).json({ok:false,error:'device_id required'});exec(`INSERT INTO device_state(device_id,camera_status,wifi_status,sensor_interval,last_seen) VALUES(?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET camera_status=excluded.camera_status,wifi_status=excluded.wifi_status,sensor_interval=excluded.sensor_interval,last_seen=excluded.last_seen`,[r.device_id,r.camera_status||'unknown',r.wifi_status||'unknown',Number(r.sensor_interval)||5,r.last_seen||new Date().toISOString()]);res.json({ok:true});});
app.get('/api/v1/state',(req,res)=>{const id=req.query.device_id||'ST-001';res.json(query('SELECT * FROM device_state WHERE device_id=?',[id])[0]||{device_id:id,camera_status:'unknown',wifi_status:'unknown',sensor_interval:5,last_seen:null});});
app.post('/api/v1/commands',requireAdmin,(req,res)=>{const {command,value=null,device_id='ST-001'}=req.body||{};const allowed=['CAPTURE','CAMERA_ON','CAMERA_OFF','SET_INTERVAL'];if(!allowed.includes(command))return res.status(400).json({ok:false,error:'Invalid command'});if(command==='SET_INTERVAL'&&(!Number.isInteger(Number(value))||Number(value)<2||Number(value)>3600))return res.status(400).json({ok:false,error:'Sensor interval must be 2–3600 seconds'});const now=new Date().toISOString();exec('INSERT INTO commands(device_id,command,value,status,created_at,updated_at) VALUES(?,?,?,\'queued\',?,?)',[device_id,command,value===null?null:String(value),now,now]);res.json({ok:true,command_id:query('SELECT last_insert_rowid() id')[0].id,status:'queued'});});
app.get('/api/v1/commands',(req,res)=>{const limit=Math.min(500,Math.max(1,Number(req.query.limit)||100));res.json(query('SELECT * FROM commands ORDER BY id DESC LIMIT ?',[limit]));});
app.get('/api/v1/commands/pending',requireDevice,(req,res)=>{res.json(query("SELECT * FROM commands WHERE status='queued' AND device_id=? ORDER BY id ASC LIMIT 20",[req.query.device_id||'ST-001']));});
app.post('/api/v1/commands/:id/ack',requireDevice,(req,res)=>{const status=['executed','failed'].includes(req.body?.status)?req.body.status:'executed';const detail=String(req.body?.detail||'').slice(0,500);exec('UPDATE commands SET status=?,updated_at=?,detail=? WHERE id=? AND status=\'queued\'',[status,new Date().toISOString(),detail,Number(req.params.id)]);res.json({ok:true,status});});
function parseCsv(text){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}else if(c==='"')quoted=true;else if(c===','){row.push(field);field='';}else if(c==='\n'){row.push(field.replace(/\r$/,''));rows.push(row);row=[];field='';}else field+=c;}if(field.length||row.length){row.push(field.replace(/\r$/,''));rows.push(row);}return rows;}
app.post('/api/v1/import/legacy-csv',requireAdmin,(req,res)=>{const csv=String(req.body?.csv_text||'').replace(/^\uFEFF/,'');if(!csv.trim())return res.status(400).json({ok:false,error:'CSV is empty'});const parsed=parseCsv(csv);if(parsed.length<2)return res.status(400).json({ok:false,error:'CSV has no data rows'});const headers=parsed[0].map(x=>x.trim().toLowerCase());const idx=name=>headers.indexOf(name);const required=['record_id','timestamp'];if(required.some(x=>idx(x)<0))return res.status(400).json({ok:false,error:'CSV needs record_id and timestamp columns'});let imported=0,skipped=0;for(const row of parsed.slice(1)){const val=name=>{const i=idx(name);return i<0?null:(row[i]??'');};const num=name=>{const v=val(name);if(v===null||v==='')return null;const n=Number(v);return Number.isFinite(n)?n:null;};const id=Number(val('record_id')),timestamp=val('timestamp');if(!Number.isInteger(id)||!timestamp){skipped++;continue;}const device=val('device_id')||'ST-001';const camera=val('camera_status')||'unknown';const wifi=val('wifi_status')||'unknown';const flags=(val('flags')||'').split('|').filter(Boolean);try{db.run('INSERT INTO telemetry(device_id,record_id,timestamp,temperature,humidity,battery_voltage,battery_current,power,energy_wh,wifi_status,camera_status,flags) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',[device,id,timestamp,num('temperature_c'),num('humidity_rh'),num('battery_voltage_v'),num('battery_current_ma'),num('power_w'),num('energy_wh'),wifi,camera,JSON.stringify(flags)]);imported++;}catch{skipped++;}}persist();res.json({ok:true,imported,skipped,note:'Legacy fly_count values were not imported as image detections because original image files are not included in the CSV.'});});
app.get('/api/v1/export.csv',(_q,res)=>{const tele=query('SELECT * FROM telemetry ORDER BY id');const imgs=query('SELECT * FROM images ORDER BY id');const byTime=new Map(imgs.map(x=>[`${x.device_id}|${x.timestamp}`,x]));const esc=v=>'"'+String(v??'').replaceAll('"','""')+'"';const lines=[['record_id','device_id','timestamp','temperature_c','humidity_rh','battery_voltage_v','battery_current_ma','power_w','energy_wh','camera_status','wifi_status','image_id','fly_count','confidence','flags'].map(esc).join(',')];for(const r of tele){const im=byTime.get(`${r.device_id}|${r.timestamp}`);lines.push([r.record_id,r.device_id,r.timestamp,r.temperature,r.humidity,r.battery_voltage,r.battery_current,r.power,r.energy_wh,r.camera_status,r.wifi_status,im?.image_id,im?.fly_count,im?.confidence,r.flags].map(esc).join(','));}res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="smarttrap_export.csv"');res.setHeader('X-Export-Count',String(tele.length));res.send('\uFEFF'+lines.join('\r\n'));});

app.get('/api/v1/export/images.csv',(_q,res)=>{
 const rows=query('SELECT device_id,image_id,timestamp,file_name,fly_count,confidence,source FROM images ORDER BY id');
 const esc=v=>'"'+String(v??'').replaceAll('"','""')+'"';
 const lines=[['device_id','image_id','timestamp','file_name','fly_count','confidence','source'].map(esc).join(',')];
 for(const r of rows)lines.push([r.device_id,r.image_id,r.timestamp,r.file_name,r.fly_count,r.confidence,r.source].map(esc).join(','));
 res.setHeader('Content-Type','text/csv; charset=utf-8');
 res.setHeader('Content-Disposition','attachment; filename="smarttrap_images.csv"');
 res.setHeader('X-Export-Count',String(rows.length));
 res.send('\uFEFF'+lines.join('\r\n'));
});
// Serve the built React application from the same public web service (Render exposes one port).
const frontendDist=path.join(root,'frontend','dist');
if(fs.existsSync(frontendDist)){app.use(express.static(frontendDist));app.get('*',(req,res,next)=>{if(req.path.startsWith('/api/')||req.path.startsWith('/images/'))return next();res.sendFile(path.join(frontendDist,'index.html'));});}
const port=Number(process.env.PORT)||8000;
app.listen(port,'0.0.0.0',()=>{
 persist();console.log(`SmartTrap listening on port ${port}`);
 if(process.env.RUN_SIMULATOR==='true'){
  const sim=spawn(process.execPath,[path.join(root,'simulator','simulator.js')],{cwd:root,stdio:'inherit',env:{...process.env,API_URL:`http://127.0.0.1:${port}`,DATA_DIR:dataDir,DEVICE_TOKEN}});
  sim.on('exit',code=>console.error(`[SIMULATOR] exited with code ${code}`));
 }
});
