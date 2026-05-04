const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');

// Table pour les codes d'activité (à créer)
const ActivityCode = sequelize.define('ActivityCode', {
  code: { type: DataTypes.STRING, primaryKey: true },
  frenchName: DataTypes.STRING,
  category: DataTypes.STRING,
}, { timestamps: false });

async function importActivityCodes() {
  console.log('🚀 Import des codes d\'activité...\n');
  
  await sequelize.authenticate();
  await ActivityCode.sync({ force: true });
  
  const filePath = process.argv[2];
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      continue;
    }
    
    const parts = line.split(',');
    if (parts.length < 3) continue;
    
    const code = parts[1]?.replace(/"/g, '').trim();
    const frenchName = parts[2]?.replace(/"/g, '').trim();
    
    if (code && frenchName && code !== 'COD_DOM_VAL') {
      await ActivityCode.upsert({ code, frenchName, category: 'ACT_ECON' });
      imported++;
      
      if (imported % 100 === 0) {
        console.log(`📊 ${imported} codes importés`);
      }
    }
  }
  
  console.log(`\n✅ ${imported} codes d'activité importés`);
  await sequelize.close();
}

importActivityCodes();