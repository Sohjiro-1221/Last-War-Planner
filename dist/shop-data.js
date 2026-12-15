/* User screenshot reference data; null means unresolved, not free. */
(function(root){root.ShopData={
  "source": "User-supplied shop screenshots, 2026-11-23",
  "crystalShop": {
    "reset": "calendar-month",
    "gold": {
      "quantity": 500,
      "cost": 5000,
      "limit": 24
    },
    "silver": {
      "quantity": 5000,
      "cost": 5000,
      "limit": 50
    },
    "mobilizationVoucher": {
      "quantity": 1,
      "cost": 5000,
      "limit": 20
    },
    "weeklyTakeAll": {
      "quantity": 1,
      "cost": 20000,
      "limit": 2
    },
    "advancedPass": {
      "quantity": 1,
      "cost": 5000,
      "limit": 4
    },
    "premiumPass": {
      "quantity": 1,
      "cost": 20000,
      "limit": 2
    },
    "diamonds": {
      "quantity": 100,
      "cost": 500,
      "limit": 80
    },
    "speedup": {
      "hours": 1,
      "cost": 2000,
      "currency": "separate pale-blue currency shown; identity unconfirmed",
      "limit": 100,
      "requiresFactoryLevel": 20
    }
  },
  "glitter": {
    "silverPacks": [
      {
        "coins": 80,
        "cost": 5000,
        "limit": 6
      },
      {
        "coins": 100,
        "cost": 10000,
        "limit": 15
      }
    ],
    "goldPacks": [
      {
        "coins": 200,
        "cost": 2000,
        "limit": 5
      },
      {
        "coins": 500,
        "cost": 5000,
        "limit": 2
      },
      {
        "coins": 1000,
        "cost": 10000,
        "limit": 2
      }
    ],
    "dailyDiamonds": {
      "quantity": 100,
      "limit": 1,
      "cost": 0
    },
    "dailyCoins": {
      "quantity": 60,
      "limit": 1,
      "currency": "diamonds",
      "cost": 500,
      "includedInBudget": false,
      "note": "Diamond cost retained from earlier reference; user confirmed Diamonds are deliberately excluded from planning."
    },
    "milestones": [
      {"coins": 100, "name": "Hero Choice Chests", "amount": 10, "icon": "heroChoice"},
      {"coins": 400, "name": "UR Decoration Chest", "amount": 1, "icon": "decorationChestUR"},
      {"coins": 1000, "name": "Lv. 5 Drone Component Choice Chest", "amount": 1, "icon": "droneComponentChoice5"},
      {"coins": 2500, "name": "Drone Parts", "amount": 150, "icon": "droneParts"},
      {"coins": 4000, "name": "Universal Decor Components", "amount": 1000, "icon": "universalDecorComponent"}
    ],
    "purchases": {
      "mythic3": {"name": "3 Mythic Blueprints", "coins": 900, "icon": "mythicBlueprint", "mythics": 3},
      "mythic4": {"name": "4 Mythic Blueprints", "coins": 1200, "icon": "mythicBlueprint", "mythics": 4},
      "mythic5": {"name": "5 Mythic Blueprints", "coins": 1500, "icon": "mythicBlueprint", "mythics": 5},
      "enchantedFungus": {"name": "Enchanted Fungus Base", "coins": 1500, "icon": "enchantedFungusBase"},
      "dualPropeller": {"name": "Dual Propeller Base", "coins": 4000, "icon": "dualPropellerBase"}
    }
  },
  "bounty": {
    "dailyFree": {
      "bullets": 10,
      "limit": 2,
      "cost": 0
    },
    "dailyDiamond": {
      "bullets": 20,
      "limit": 4,
      "cost": null,
      "note": "Included in bullet collection. Diamond costs are excluded.",
      "includedInBudget": false
    },
    "blitz": {"bullets": 80, "silver": 5000},
    "voucherPack": {"name": "Bounty Voucher Pack V", "vouchers": 60, "cost": 5000, "dailyLimit": 3},
    "milestones": [
      {"bullets": 300, "decoration": 0, "luxury": 1},
      {"bullets": 1000, "decoration": 2, "luxury": 1},
      {"bullets": 1400, "decoration": 2, "luxury": 4},
      {"bullets": 2000, "decoration": 6, "luxury": 4},
      {"bullets": 3000, "decoration": 6, "luxury": 9}
    ],
    "silverPacks": [
      {
        "bullets": 80,
        "cost": 5000,
        "limit": 6
      },
      {
        "bullets": 100,
        "cost": 10000,
        "limit": 6
      }
    ],
    "dailyGoldPacks": [
      {
        "bullets": 200,
        "cost": 2000,
        "limit": 1
      },
      {
        "bullets": 500,
        "cost": 5000,
        "limit": 1
      }
    ]
  },
  "bullseye": {
    "ammo": 10,
    "cost": 5000,
    "currency": "silver",
    "limit": 5
  },
  "mobilization": {
    "goldPacks": [
      {
        "coupons": 10,
        "cost": 500,
        "limit": 1
      },
      {
        "coupons": 20,
        "cost": 1000,
        "limit": 1
      },
      {
        "coupons": 40,
        "cost": 2000,
        "limit": 1
      },
      {
        "coupons": 100,
        "cost": 5000,
        "limit": 2
      },
      {
        "coupons": 200,
        "cost": 10000,
        "limit": 2
      }
    ],
    "milestones": [
      {
        "spend": 20,
        "reward": "coupons",
        "quantity": 20
      },
      {
        "spend": 80,
        "reward": "coupons",
        "quantity": 40
      },
      {
        "spend": 200,
        "reward": "coupons",
        "quantity": 100
      },
      {
        "spend": 400,
        "reward": "MR",
        "quantity": 5
      },
      {
        "spend": 600,
        "reward": "coupons",
        "quantity": 300
      }
    ],
    "voucherCoupons": 10,
    "voucherGoldValue": 500
  },
  "energyLootQuest": [
    {"paid":20000,"hero":80,"skill":90,"legendary":5},
    {"paid":30000,"hero":0,"skill":60,"legendary":10},
    {"paid":40000,"hero":0,"skill":80,"legendary":10}
  ],
  "weeklyPass": {
    "reset": "weekly",
    "takeAll": {
      "cost": 2000,
      "limit": 1,
      "rewards": {
        "armamentCore": 84,
        "droneParts": 105,
        "droneComponentChestLv4": 7,
        "heroEXPChestUR": 21,
        "coinChestUR": 21
      }
    },
    "individual": [
      {
        "name": "Armament Core",
        "season": 4,
        "quantity": 84,
        "cost": 500,
        "limit": 1
      },
      {
        "name": "Drone Parts",
        "season": 1,
        "quantity": 105,
        "cost": 500,
        "limit": 1
      },
      {
        "name": "Drone Component Chest Lv4",
        "season": 2,
        "quantity": 7,
        "cost": 500,
        "limit": 1
      },
      {
        "name": "Hero EXP Chest UR",
        "quantity": 21,
        "cost": 500,
        "limit": 1
      },
      {
        "name": "Coin Chest UR",
        "quantity": 21,
        "cost": 500,
        "limit": 1
      }
    ]
  },
  "battlePass": {
    "advancedGold": 500,
    "premiumGold": 2000,
    "heroGrowth": {
      "advanced": {
        "heroShardWeaponChoiceChest": 20,
        "recruitTickets": 15,
        "skillMedals": 3000
      },
      "premium": {
        "heroShardWeaponChoiceChest": 55,
        "skillMedalLuckyChest": 1,
        "recruitTickets": 30,
        "skillMedals": 7000
      }
    },
    "droneTraining": {
      "advanced": {
        "skillChipChestSSR": 3,
        "premiumChipMaterial": 300,
        "basicChipMaterial": 1100,
        "skillChipChestSR": 8,
        "droneCombatBoostEXPCard": 12
      },
      "premium": {
        "skillChipChestSSR": 6,
        "premiumChipMaterial": 800,
        "basicChipMaterial": 1600,
        "skillChipChoiceChestUR": 1,
        "droneCombatBoostEXPCard": 19
      }
    },
    "overlordTraining": {
      "advanced": {
        "bondBadge": 3,
        "trainingCertificate": 50,
        "trainingGuidebook": 15000,
        "trainingGuidebookChest": 60
      },
      "premium": {
        "bondBadge": 9,
        "trainingCertificate": 120,
        "trainingGuidebookChest": 600
      }
    },
    "overlordHandbook": {
      "cost": 2500,
      "durationDays": 30,
      "approximateIntervalMonths": 2,
      "rewards": {
        "overlordSkillBadge10K": 1,
        "gorillaOverlordShard": 130,
        "overlordSkillBadge": 11000
      }
    },
    "exclusiveWeapon": {
      "cost": 2000,
      "inSeasonOnly": true,
      "rewards": {
        "heroUniversalShardUR": 30,
        "skillMedalLuckyChest": 4,
        "resourceChoiceChestUR": 4,
        "exclusiveWeaponShard": 70,
        "resourceChoiceChestSSR": 16,
        "skillMedal": 7000
      }
    }
  },
  "retainedAssumptions": {
    "glitterFreeDays": 6,
    "glitterMRPrice": 300,
    "glitterMRLimit": 5,
    "bullseyeFreeAmmo": 110,
    "mobilizationVoucherGoldEquivalent": 500,
    "note": "Daily totals and MR redemption assumptions are retained from earlier user confirmation; Mobilization voucher value confirmed as 500 Gold."
  }
};})(typeof self!=="undefined"?self:globalThis);

ShopData.factoryOutputPer3Hours=[0,4,8,12,16,20,24,28,32,36,40,44,48,52,56,60,66,72,78,84,90,98,107,121,134,147];

// Crystal Boss phase boundaries, in millions of damage, indexed by season.
// https://cpt-hedge.com/guides/crystal-event#damage-ranges-per-season
ShopData.bossDamageRanges=[
 null,
 [100,400,900,1600,3000,5500],
 [300,800,1500,2200,4500,7500],
 [500,1000,2000,3000,5500,10000],
 [800,1200,2500,5500,7500,13000],
 [1000,1600,3500,5500,10000,18000],
 [1200,2000,5000,7200,14000,24500],
 [1500,2500,7000,9500,20000,35000],
];
ShopData.bossDamageCap=function(season=5){
 const bounds=ShopData.bossDamageRanges[Number(season)];
 return bounds?bounds[bounds.length-1]/1000:0;
};
ShopData.bossReward=function(damageG,season=5){
 const bounds=ShopData.bossDamageRanges[Number(season)];
 const damage=Math.round(Number(damageG)*1e9);
 if(!bounds||!Number.isFinite(damage)||damage<0)return 0;
 let steps=0;
 for(let phase=1;phase<bounds.length;phase++){
  const start=bounds[phase-1]*1e6,end=bounds[phase]*1e6;
  if(damage<=start)break;
  steps+=Math.floor((Math.min(damage,end)-start)/((end-start)/100));
 }
 return steps*60;
};

ShopData.passes=[
  {
    "id": "monthly",
    "name": "Super Monthly Pass",
    "gold": 2500,
    "frequency": "30 days",
    "voucher": "monthlyPass"
  },
  {
    "id": "coin",
    "name": "Coin Weekly Pass",
    "gold": 500,
    "frequency": "Weekly"
  },
  {
    "id": "exp",
    "name": "EXP Weekly Pass",
    "gold": 500,
    "frequency": "Weekly"
  },
  {
    "id": "parts",
    "name": "Drone Parts Weekly Pass",
    "gold": 500,
    "frequency": "Weekly",
    "fromSeason": 1,
    "previous": "Diamond Weekly Pass"
  },
  {
    "id": "components",
    "name": "Drone Components Weekly Pass",
    "gold": 500,
    "frequency": "Weekly",
    "fromSeason": 2,
    "previous": "Food Weekly Pass"
  },
  {
    "id": "core",
    "name": "Armament Core Weekly Pass",
    "gold": 500,
    "frequency": "Weekly",
    "fromSeason": 4,
    "previous": "Iron Weekly Pass"
  },
  {
    "id": "takeAll",
    "name": "Weekly Take All Pass",
    "gold": 2000,
    "frequency": "Weekly",
    "voucher": "weeklyTakeAll"
  },
  {
    "id": "heroAdvanced",
    "name": "Hero Growth Advanced Battle Pass",
    "gold": 500,
    "frequency": "Event",
    "event": "Bounty Hunter",
    "voucher": "advancedPass"
  },
  {
    "id": "heroPremium",
    "name": "Hero Growth Premium Battle Pass",
    "gold": 2000,
    "frequency": "Event",
    "event": "Bounty Hunter",
    "voucher": "premiumPass"
  },
  {
    "id": "overlordAdvanced",
    "name": "Overlord Training Advanced Battle Pass",
    "gold": 500,
    "frequency": "Event",
    "event": "Glittering Market",
    "voucher": "advancedPass"
  },
  {
    "id": "overlordPremium",
    "name": "Overlord Training Premium Battle Pass",
    "gold": 2000,
    "frequency": "Event",
    "event": "Glittering Market",
    "voucher": "premiumPass"
  },
  {
    "id": "droneAdvanced",
    "name": "Drone Training Advanced Battle Pass",
    "gold": 500,
    "frequency": "Event",
    "event": "Bullseye",
    "voucher": "advancedPass"
  },
  {
    "id": "dronePremium",
    "name": "Drone Training Premium Battle Pass",
    "gold": 2000,
    "frequency": "Event",
    "event": "Bullseye",
    "voucher": "premiumPass"
  },
  {
    "id": "seasonAdvanced",
    "name": "Advanced Season Pass",
    "voucherCount": 2,
    "gold": 1000,
    "frequency": "Season",
    "voucher": "advancedPass"
  },
  {
    "id": "seasonLuxury",
    "name": "Luxury Season Pass",
    "gold": 2000,
    "frequency": "Season",
    "voucher": "premiumPass"
  },
  {
    "id": "weaponAdvanced",
    "name": "Exclusive Weapon Advanced",
    "gold": 500,
    "frequency": "Release",
    "maxSeason": 5,
    "voucher": "advancedPass"
  },
  {
    "id": "weaponPremium",
    "name": "Exclusive Weapon Premium",
    "gold": 2000,
    "frequency": "Release",
    "maxSeason": 5,
    "voucher": "premiumPass"
  }
];

ShopData.weaponHeroes={1:{Tank:"Kimberly",Air:"DVA",Missile:"Tesla"},2:{Tank:"Murphy",Air:"Carlie",Missile:"Swift"},3:{Tank:"Marshall",Air:"Schuyler",Missile:"McGregor"},4:{Air:"Lucius",Missile:"Adam",Tank:"Williams"},5:{Missile:"Fiona",Tank:"Stetmann",Air:"Morrison"}};

ShopData.seasons={1:{name:"Crimson Plague",pack:"Mutant Crystal Pack",icon:"mutantCrystals",color:"#c084fc"},2:{name:"Polar Storm",pack:"Coal Pack",icon:"coal",color:"#60a5fa"},3:{name:"Golden Kingdom",pack:"Mithril Pack",icon:"mithril",color:"#fbbf24"},4:{name:"Evernight Isle",pack:"Stone Pack",icon:"stone",color:"#818cf8"},5:{name:"Wild West",pack:"Coffee Beans Pack",icon:"coffeeBean",color:"#92400e"},6:{name:"Lost Rainforest",pack:"Rainforest Mushroom Pack",icon:"rainforestMushroom",color:"#4ade80"},7:{name:"Return to the Golden Realm",pack:"Mithril Pack",icon:"mithril",color:"#fbbf24"}};
ShopData.paidGoldPacks=[500,1000,2000,2500,5000,10000,50000,100000].map(gold=>({gold,bonus:gold/20}));

// HQ Survivor Pack Costs. Each VIP Exclusive Pack is a one-time purchase.
ShopData.vipSurvivors={
 taylor:{name:'Adventurer Taylor',shardIcon:'assets/taylorShard.png',packs:[
  [1,500,10],[2,1000,25],[3,2000,50],[4,2000,50],[5,5000,110],[6,5000,110],[7,10000,230],
 ]},
 shirley:{name:'Agent Shirley',shardIcon:'assets/shirleyShard.png',packs:[
  [8,1000,10],[9,2000,25],[10,5000,60],[11,10000,120],[12,10000,120],[13,10000,120],[14,10000,130],
 ]},
};
