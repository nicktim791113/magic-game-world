import QRCode from 'qrcode';
import { homeCode, official } from '../js/home-link.js';

const code = homeCode(process.argv[2]);
if (!code) throw new Error('找不到家用電腦位址');
console.log('正式站「多人連線」電腦碼  ' + code);
console.log('第一次可掃碼配對，之後直接從魔法遊戲世界進入。');
console.log(await QRCode.toString(official + '#pair=' + code, {
  type:'utf8', margin:4, color:{ dark:'#ffffff',light:'#000000' },
}));
