
const fs=require('fs'), parser=require(process.argv[2]);
const files=process.argv.slice(3); let bad=0;
for(const f of files){try{parser.parse(fs.readFileSync(f,'utf8'),{sourceType:'module',plugins:['typescript','jsx','decorators-legacy','importAttributes']});}catch(e){bad++;console.log(f+': '+e.message)}}
console.log('Parsed '+files.length+' TS/TSX files; syntax errors: '+bad); process.exitCode=bad?1:0;
