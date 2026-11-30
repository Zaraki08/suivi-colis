export const ST=['Enregistré','Pris en charge','En transit','Arrivé à une étape de transit','En cours de livraison','Livré','Retardé','Incident',"En attente d'informations",'Annulé'] as const
// Progression par défaut le long de l’itinéraire. Modifiez ces pourcentages pour adapter chaque statut.
export const STATUS_PROGRESS:Record<(typeof ST)[number],number>={'Enregistré':0,'Pris en charge':15,'En transit':45,'Arrivé à une étape de transit':65,'En cours de livraison':90,'Livré':100,'Retardé':45,'Incident':45,"En attente d'informations":45,'Annulé':45}
export const MODES:Record<string,string>={air:'Aérien',sea:'Maritime',road:'Routier',postal:'Postal',other:'Autre'}
