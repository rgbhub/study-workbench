// Run with node pipeline/tests/study_flow.mjs. All writes go to a fresh fixture.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const root=fileURLToPath(new URL("../../",import.meta.url));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"study-flow-"));
const vault=path.join(temp,"vault"), studio=path.join(temp,"studio");
const plugin=fs.readFileSync(path.join(root,"study-vault/.obsidian/plugins/study-workbench-bridge/main.js"),"utf8");
function fragment(head,tail){
 const at=plugin.indexOf(head),end=plugin.indexOf(tail,at+1);
 assert(at>=0 && end>at,head);
 return plugin.slice(at,end);
}
const setup=fragment("function readStudyTimeline","function toLocalMediaUrl")+fragment("function getSurroundingShots","const AGENT_TOOLS");
{
 const handler = Function(fragment("function studyVideoKeys(", "module.exports = class StudyWorkbenchBridge") +
   "return studyVideoKeys;")();
 const doc = {querySelector:()=>null, body:{closest:()=>null}};
 const rect = ()=>({top:0,bottom:440});
 const video = {isConnected:true, currentTime:8, duration:12, paused:true, getBoundingClientRect:rect,
   getClientRects:()=>[rect()], closest:()=>null, play(){this.paused=false;return Promise.resolve()}, pause(){this.paused=true}};
 const pane = {ownerDocument:doc,contains:x=>x===video,getBoundingClientRect:rect,querySelectorAll:()=>[video]};
 const keydown = handler({activeLeaf:{view:{containerEl:pane}}});
 function key(key,more={}) {
   let handled=false;
   keydown({key,target:doc.body,currentTarget:{document:doc,innerHeight:800},timeStamp:10,
     preventDefault(){handled=true},stopImmediatePropagation(){},...more});
   return handled;
 }
 assert(key(" ")); assert(!video.paused);
 key(" ",{repeat:true});assert(!video.paused);
 key(" ");assert(video.paused);
 key("ArrowRight");assert.equal(video.currentTime,12);
 key("ArrowLeft");key("ArrowLeft",{repeat:true,timeStamp:35});assert.equal(video.currentTime,7);
 key("ArrowLeft",{repeat:true,timeStamp:160});assert.equal(video.currentTime,2);
 key("ArrowLeft");assert.equal(video.currentTime,0);
 for (const props of [{ctrlKey:true},{shiftKey:true},{isComposing:true},{target:{closest:()=>null,isContentEditable:true}}])
   assert(!key("ArrowRight",props));
 video.getBoundingClientRect=()=>({top:-500,bottom:-20});
 assert(!key(" "));
 video.getBoundingClientRect=rect;
 doc.querySelector=()=>({});
 assert(!key(" "));
 console.log("Study video keyboard controls passed");
}
const [has,around]=Function("fs","path","formatTime",setup+";return [hasSubtitleShots,getSurroundingShots]")(fs,path,String);
const write=(p,t)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,t)};
function send(files,...more){
 const input=files.map(([p,t])=>"===WB_FILE: "+p+" ===\n"+t+"\n===END_WB_FILE===\n").join("");
 return spawnSync(process.execPath,[path.join(root,"pipeline/receive.mjs"),"--stdin","--vault",vault,"--studio",studio,"--json",...more],{input,encoding:"utf8"});
}
try {
 const ep=path.join(temp,"Ch02-E03"), side=path.join(ep,"02_导演与时间轴/timeline.json");
 const axis={episodeId:"Ch02-E03",bpm:120,shots:[{shotId:"S01",beats:8,holdBeats:1,subtitleText:"one"},{shotId:"S02",beats:6,holdBeats:1,subtitleText:"two"}]};
 write(side,JSON.stringify(axis));
 assert.equal(around(ep,4).filter(s=>s.isCurrent).length,1);
 assert.equal(around(ep,4).find(s=>s.isCurrent).shotId,"S02");
 assert(!around(ep,7).some(s=>s.isCurrent));
 axis.shots[0].subtitleText="published";
 write(path.join(ep,"04_成片交付/final_manifest.json"),JSON.stringify({schema:"wb.final.v1",episodeId:axis.episodeId,timeline:axis}));
 assert(has(ep));assert.equal(around(ep,1)[0].text,"published");
 let n=0;
 for(let j=1;j<=4;j++){
  const e="Ch02-E0"+j;
  const dir=path.join(root,"study-video-studio/workspace/Ch02",e);
  const mf=path.join(dir,"04_成片交付/final_manifest.json");
  if(!fs.existsSync(mf))continue;
  const t=JSON.parse(fs.readFileSync(mf,"utf8")).timeline;
  assert(has(dir));
  let cur=0;
  for(const sh of t.shots){
   const dur=sh.beats*60/t.bpm;
   for(const x of [cur,cur+dur/2,cur+dur-1/30]){
    const current=around(dir,x).filter(s=>s.isCurrent);
    assert.equal(current.length,1);assert.equal(current[0].shotId,sh.shotId);assert.equal(current[0].text,sh.subtitleText);
   }
   cur+=dur;n++;
  }
  assert.equal(t.totalSec,cur);
 }
 console.log("Timeline boundaries passed, live shots:",n);
 const note="01_Courses/sample/E01.md";
 const incoming="---\ntype: episode\ncourse: sample\nstatus: todo\nstage: 1\n---\nNew body\n## 📝 看片笔记（新版）\n-\n---\n## 🤖 AI 伴读与随堂自测记录\n---\n## 📖 分镜\nfresh";
 const prior=incoming.replace("todo","mastered").replace("stage: 1","stage: 3").replace("新版","旧版").replace("自测记录","自测").replace("\n-\n","\n[01:15] test note\n").replace("fresh","old");
 const append=Function("todayStr","return ({"+fragment("async appendToNoteFile(","async updateNoteProgressByFile(")+"}).appendToNoteFile")(()=>"2026-12-20");
 let old=prior;
 await append.call({app:{vault:{read:async()=>old,modify:async(_,text)=>{old=text}}},getLiveContext:()=>null,recordActivity(){}},{basename:"test"},"test companion record");
 const target=path.join(vault,note);
 write(target,old);
 const first=send([[note,incoming]]);
 assert.equal(first.status,0,first.stderr);
 const result=fs.readFileSync(target,"utf8");
 for(const token of ["stage: 3","mastered","test companion record","[01:15]","fresh"])assert(result.includes(token),token);
 assert.equal(fs.readFileSync(path.join(JSON.parse(first.stdout).backupDirs[0],note+".bak"),"utf8"),old);
 assert.equal(send([[note,incoming]]).status,0);
 assert.equal(fs.readFileSync(target,"utf8"),result);
 const episode="engine/src/episodes/Ch02-E01/Episode.tsx";
 write(path.join(studio,episode),"keep");
 assert.notEqual(send([["01_Courses/sample/next.md","first"],[episode,"changed"]]).status,0);
 assert(!fs.existsSync(path.join(vault,"01_Courses/sample/next.md")));
 assert.equal(fs.readFileSync(path.join(studio,episode),"utf8"),"keep");
 assert.notEqual(send([[episode,"same"],[episode,"same"]],"--overwrite").status,0);
 assert.equal(send([[episode,"changed"]],"--overwrite","--dry-run").status,0);
 assert.equal(fs.readFileSync(path.join(studio,episode),"utf8"),"keep");
 assert.equal(send([[episode,"changed"]],"--overwrite").status,0);
 console.log("Merge, backups, idempotence and conflict preflight passed");

 // Test import_v11_course.mjs (--videos guard + --append incremental publishing)
 const sha=(p)=>createHash("sha256").update(fs.readFileSync(p)).digest("hex");
 const v11Chapter=path.join(temp,"v11_chapter");
 function makeV11Ep(epId, finalize=true){
  const epDir=path.join(v11Chapter,epId);
  const scPath=path.join(epDir,"01_文稿/04_script.json");
  const sc={episodeId:epId,pack:"bio",title:"Title "+epId,courseKind:"knowledge",segments:[{segId:"P01",subtitleText:"第一句",ttsText:"第一句"}]};
  write(scPath,JSON.stringify(sc));
  write(path.join(epDir,"01_文稿/reading_note.md"),"# Map\nBody for "+epId+"\n");
  if(!finalize) return;
  const mp4=path.join(epDir,"04_成片交付",epId+"_ruanmei_1080p30.mp4");
  write(mp4,"FAKE_MP4_"+epId);
  const tl={episodeId:epId,fps:30,bpm:120,totalFrames:60,totalSec:2,timingMode:"local-gsv-ruanmei",shots:[{shotId:"S01",beats:4,holdBeats:1,subtitleText:"第一句",ttsText:"第一句"}]};
  write(path.join(epDir,"04_成片交付/final_manifest.json"),JSON.stringify({schema:"wb.final.v1",episodeId:epId,pack:"bio",preset:"ruanmei",video:path.basename(mp4),videoSha256:sha(mp4),scriptSha256:sha(scPath),timeline:tl}));
 }
 makeV11Ep("ChX-E01",true);
 makeV11Ep("ChX-E02",false);
 const impV11=(...a)=>spawnSync(process.execPath,[path.join(root,"study-vault/_scripts/import_v11_course.mjs"),"--vault",vault,...a],{encoding:"utf8"});
 // Passing --videos without --legacy must fail
 assert.notEqual(impV11("--course","chx-test","--title","ChX","--v11",v11Chapter,"--videos",v11Chapter).status,0);
 // Initial --append creates course with E01 only and skips unfinalized E02
 const r1=impV11("--course","chx-test","--title","ChX","--v11",v11Chapter,"--append");
 assert.equal(r1.status,0,r1.stderr);
 const e1Note=path.join(vault,"01_Courses/chx-test/ChX-E01.md");
 assert(fs.existsSync(e1Note));
 assert(!fs.existsSync(path.join(vault,"01_Courses/chx-test/ChX-E02.md")));
 // Simulate user learning progress on E01, then finalize E02 and run --append
 const e1Edited=fs.readFileSync(e1Note,"utf8").replace("status: todo","status: mastered")+"\nUSER_HANDWRITTEN_NOTE\n";
 fs.writeFileSync(e1Note,e1Edited,"utf8");
 // Without --append, existing course must be rejected
 assert.notEqual(impV11("--course","chx-test","--title","ChX","--v11",v11Chapter).status,0);
 makeV11Ep("ChX-E02",true);
 const r2=impV11("--course","chx-test","--title","ChX","--v11",v11Chapter,"--append");
 assert.equal(r2.status,0,r2.stderr);
 assert.equal(fs.readFileSync(e1Note,"utf8"),e1Edited);
 assert(fs.existsSync(path.join(vault,"01_Courses/chx-test/ChX-E02.md")));
 const ovText=fs.readFileSync(path.join(vault,"01_Courses/chx-test/00_课程总览.md"),"utf8");
 assert(ovText.includes("[[ChX-E01]]") && ovText.includes("[[ChX-E02]]"));
 console.log("V11 importer --append incremental publishing passed");

 // Test generic import_showreel_course.mjs (--spec + --append)
 const srDir=path.join(temp,"showreel");
 const srProj1=path.join(srDir,"proj1"), srProj2=path.join(srDir,"proj2");
 write(path.join(srProj1,"audio/narration.json"),JSON.stringify({duration:12,segments:[{id:"s1",start:0,end:5,text:"欢迎学习第一步"}]}));
 write(path.join(srProj2,"audio/narration.json"),JSON.stringify({duration:10,segments:[{id:"s1",start:0,end:4,text:"第二步操作"}]}));
 write(path.join(srDir,"L01.mp4"),"MP4_1");
 write(path.join(srDir,"L02.mp4"),"MP4_2");
 const specPath=path.join(srDir,"spec.json");
 write(specPath,JSON.stringify({course:"sr-demo",title:"Showreel Demo",kind:"skill",accent:"amber",lessons:[{epId:"L01",title:"Lesson 1",videoFile:"L01.mp4",projectDir:"proj1",practiceTask:"做一遍"}]}));
 const impSr=(...a)=>spawnSync(process.execPath,[path.join(root,"study-vault/_scripts/import_showreel_course.mjs"),"--vault",vault,...a],{encoding:"utf8"});
 const sr1=impSr("--spec",specPath);
 assert.equal(sr1.status,0,sr1.stderr);
 const srL1=path.join(vault,"01_Courses/sr-demo/L01.md");
 assert(fs.existsSync(srL1));
 const srL1Edited=fs.readFileSync(srL1,"utf8")+"\nKEEP_MY_NOTE\n";
 fs.writeFileSync(srL1,srL1Edited,"utf8");
 write(specPath,JSON.stringify({course:"sr-demo",title:"Showreel Demo",kind:"skill",accent:"amber",lessons:[{epId:"L01",title:"Lesson 1",videoFile:"L01.mp4",projectDir:"proj1"},{epId:"L02",title:"Lesson 2",videoFile:"L02.mp4",projectDir:"proj2"}]}));
 const sr2=impSr("--spec",specPath,"--append");
 assert.equal(sr2.status,0,sr2.stderr);
 assert.equal(fs.readFileSync(srL1,"utf8"),srL1Edited);
 assert(fs.existsSync(path.join(vault,"01_Courses/sr-demo/L02.md")));
 assert(has(path.join(vault,"01_Courses/sr-demo/.meta/L02")));
 console.log("Generic showreel importer --spec & --append passed");
}finally{
 if(path.dirname(temp)===path.resolve(os.tmpdir()) && path.basename(temp).startsWith("study-flow-"))fs.rmSync(temp,{recursive:true,force:true});
}
