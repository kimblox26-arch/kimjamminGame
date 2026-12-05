// 윈도우 실행 파일(.exe)의 아이콘을 게임 아이콘으로 바꿈: node seticon.js 실행파일 아이콘.ico
const fs = require('fs'), path = require('path');
const ResEdit = require(require.resolve('resedit', { paths: [process.cwd(), __dirname] }));
const [exe, ico] = process.argv.slice(2);
const data = fs.readFileSync(exe);
const ex = ResEdit.NtExecutable.from(data, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(ex);
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(ico));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const id = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, iconFile.icons.map(i => i.data));
// 파일 정보 (속성 창에 보이는 이름)
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
if (vi) {
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: '계곡 낚시', ProductName: '계곡 낚시', OriginalFilename: path.basename(exe) });
  vi.setFileVersion(1, 8, 0, 0, 1033); vi.setProductVersion(1, 8, 0, 0, 1033);
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(ex);
fs.writeFileSync(exe, Buffer.from(ex.generate()));
console.log('아이콘 바꿈:', exe);
