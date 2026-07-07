const SYSTEM = {
  starMass:    0.78,          // solar masses
  starClass:  'K3 V',
  starColor:  '#f5c842',
  planets: [
    { name:'Gas Giant I', au:0.46, mass_earth:963, diam_km:131131,
      type:'gas', color:'#c87d3a',
      moons: [
        { name:'Dingir', km:4067178, r:8, color:'#a066cc', uwp:'AA89A9-F',
          desc:'...' },
      ]
    },
  ],
  calendar: {
    enabled:      true,
    hoursPerDay:  48,
    monthsPerYear:24,
    monthNames:   ['Pale Waking', 'Sproutanu', ...],
    epochImpYear: 1002,
    scenarioImpYear: 1117,
    scenarioImpDay:  47,
  }
};