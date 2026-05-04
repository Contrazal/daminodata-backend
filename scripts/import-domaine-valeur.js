const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const { DataTypes } = require('sequelize');

const ActivityCode = sequelize.define('ActivityCode', {
  type: { type: DataTypes.STRING },
  code: { type: DataTypes.STRING, primaryKey: true },
  frenchName: DataTypes.STRING,
}, { timestamps: false });

async function importDomaineValeur() {
  console.log('🚀 Import des codes d\'activité...\n');
  await sequelize.authenticate();
  await ActivityCode.sync({ force: true });
  console.log('✅ Table ActivityCode créée\n');

  const fileStream = fs.createReadStream('C:\\Users\\elvis\\Downloads\\DomaineValeur.csv');
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  
  for await (const line of rl) {
    if (isFirstLine) { isFirstLine = false; continue; }
    if (!line.trim()) continue;
    
    const parts = line.split(',');
    if (parts.length < 3) continue;
    
    const type = parts[0]?.replace(/"/g, '').trim();
    const code = parts[1]?.replace(/"/g, '').trim();
    const frenchName = parts[2]?.replace(/"/g, '').trim();
    
    if (code && frenchName) {
      await ActivityCode.upsert({ type, code, frenchName });
      imported++;
      if (imported % 100 === 0) console.log(`📊 ${imported} codes importés`);
    }
  }
  
  console.log(`\n✅ ${imported} codes d'activité importés`);
  await sequelize.close();
}

importDomaineValeur();