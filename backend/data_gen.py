"""Seeded synthetic multilingual petition dataset generator for MANU."""

from __future__ import annotations

import json
import random
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

SEED = 42

DEPARTMENTS = [
    "Water Supply",
    "Electricity",
    "Roads and Infrastructure",
    "Sanitation",
    "Public Health",
    "Police and Public Safety",
    "Revenue and Land Records",
    "Public Transport",
]

LOCATIONS = [
    "Adyar Ward 173",
    "T. Nagar Ward 136",
    "Velachery Ward 179",
    "Anna Nagar Ward 101",
    "Tambaram East",
    "Mylapore Ward 125",
    "Guindy Industrial Estate",
    "Chromepet Ward 12",
    "Royapuram Ward 52",
    "Kodambakkam Ward 130",
    "Porur Main Road",
    "Perambur Ward 70",
    "Sholinganallur OMR",
    "Ambattur Ward 84",
    "Madipakkam Ward 188",
    "Thiruvanmiyur Ward 181",
]

STATUSES = ["Open", "In Progress", "Escalated", "Resolved"]

# Rich scenario bank per department:
# Each scenario has: (urgency, base_en, paraphrases_en, ta_list, tanglish_list, hi_list, te_list)
SCENARIOS: dict[str, list[dict[str, Any]]] = {
    "Water Supply": [
        {
            "urgency": "Critical",
            "en": [
                "Sewage water is mixing into the drinking water pipeline near {loc} for the past 3 days. Children and elderly residents are falling sick with vomiting.",
                "Contaminated foul-smelling drinking water is coming from taps in {loc} since Monday; at least 12 families including infants are affected.",
                "Main drinking water pipe burst next to the open drain at {loc}, causing black sewage to enter household sumps.",
            ],
            "ta": [
                "{loc} பகுதியில் குடிநீர் குழாயில் கழிவுநீர் கலந்து வருகிறது. கடந்த 3 நாட்களாக குழந்தைகள் மற்றும் முதியவர்களுக்கு வாந்தி, வயிற்றுப்போக்கு ஏற்பட்டுள்ளது.",
                "{loc} தெருவில் குடிநீர் குழாய் உடைந்து சாக்கடை நீர் கலப்பதால் சுகாதார அபாயம் ஏற்பட்டுள்ளது.",
            ],
            "tanglish": [
                "{loc} area la drinking water pipe la drainage water mix aaguthu 3 days ah. Chinna pasanga ellam sick aaguraanga, udane action edunga.",
                "Drinking water full ah smell adikuthu {loc} la, sewage mix aayiduchu pola, romba dangerous ah iruku.",
            ],
            "hi": [
                "{loc} में पीने के पानी की पाइपलाइन में गंदा नाले का पानी मिल रहा है, बच्चे बीमार पड़ रहे हैं।",
            ],
            "te": [
                "{loc} లో తాగునీటి పైపులో మురుగునీరు కలుస్తోంది, పిల్లలు అనారోగ్యానికి గురవుతున్నారు.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "No municipal water supply in {loc} for 6 consecutive days. Senior citizens and a nearby maternity clinic are struggling without water.",
                "Major water main leak at {loc} junction is wasting thousands of litres daily and leaving 80 houses completely dry.",
            ],
            "ta": [
                "{loc} பகுதியில் கடந்த 6 நாட்களாக குடிநீர் விநியோகம் முற்றிலும் நிறுத்தப்பட்டுள்ளது. முதியோர்கள் மிகவும் சிரமப்படுகின்றனர்.",
            ],
            "tanglish": [
                "{loc} la 6 days ah metro water eh varala, old age home and clinic la water illama romba kashtama iruku.",
            ],
            "hi": [
                "{loc} में पिछले 6 दिनों से पानी की सप्लाई बंद है, बुजुर्गों और क्लिनिक को भारी परेशानी हो रही है।",
            ],
            "te": [
                "{loc} లో 6 రోజులుగా నీటి సరఫరా లేదు, వృద్ధులు తీవ్ర ఇబ్బంది పడుతున్నారు.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Low water pressure in {loc} second cross street for the last two weeks; water only reaches ground floor taps for 20 minutes.",
                "Public handpump near {loc} market has a broken handle and needs repair this week.",
            ],
            "ta": [
                "{loc} பகுதியில் கடந்த இரண்டு வாரங்களாக குடிநீர் அழுத்தம் மிகவும் குறைவாக உள்ளது.",
            ],
            "tanglish": [
                "{loc} 2nd cross street la water pressure romba kammiya iruku two weeks ah, motor potalum vara maatenguthu.",
            ],
            "hi": [
                "{loc} में दो हफ्ते से पानी का प्रेशर बहुत कम आ रहा है।",
            ],
            "te": [
                "{loc} లో రెండు వారాలుగా నీటి ప్రెజర్ చాలా తక్కువగా వస్తోంది.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "Requesting a routine water meter inspection and billing address correction for our house in {loc}. There is no leak or supply interruption.",
                "Please update the owner name on the water tax card for {loc}; water supply is working fine.",
            ],
            "ta": [
                "{loc} வீட்டிற்கான குடிநீர் மீட்டர் பில் முகவரி மாற்றம் செய்ய வேண்டும். குடிநீர் விநியோகத்தில் எந்த பிரச்சனையும் இல்லை.",
            ],
            "tanglish": [
                "{loc} house ku water meter bill name correction pannanum, water supply la entha problem um illa.",
            ],
            "hi": [
                "{loc} में पानी के बिल का नाम और पता सुधारने का अनुरोध है, पानी की सप्लाई सामान्य है।",
            ],
            "te": [
                "{loc} లో వాటర్ బిల్లు పేరు మార్చాలి, నీటి సరఫరా బాగానే ఉంది.",
            ],
        },
    ],
    "Electricity": [
        {
            "urgency": "Critical",
            "en": [
                "Live 11kV overhead electric wire snapped and is sparking on the wet road outside Government School in {loc}. Immediate danger of electrocution.",
                "Distribution transformer at {loc} caught fire and is emitting thick smoke and sparks near residential apartments.",
            ],
            "ta": [
                "{loc} அரசுப் பள்ளி அருகே உயர்மின்னழுத்த கம்பி அறுந்து சாலையில் தீப்பொறி பறக்கிறது. உயிர் ஆபத்து உள்ளது, உடனே மின்சாரத்தை துண்டிக்கவும்.",
                "{loc} பகுதியில் டிரான்ஸ்பார்மர் தீப்பிடித்து புகை வருகிறது.",
            ],
            "tanglish": [
                "{loc} school gate kitta live electric wire arunthu vizhunthu spark aaguthu, rain water vera iruku, romba danger!",
                "{loc} transformer blast aagi fire varuthu, udane EB team anupunga!",
            ],
            "hi": [
                "{loc} में स्कूल के पास 11kV बिजली का तार टूटकर चिंगारी छोड़ रहा है, करंट लगने का तुरंत खतरा है।",
            ],
            "te": [
                "{loc} స్కూల్ దగ్గర కరెంట్ వైర్ తెగి మంటలు వస్తున్నాయి, వెంటనే చర్య తీసుకోండి.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Complete power outage in {loc} for over 18 hours affecting a dialysis clinic and elderly patients on oxygen concentrators.",
                "Electric pole at {loc} corner is leaning dangerously at 45 degrees after a truck hit it, threatening to fall onto pedestrians.",
            ],
            "ta": [
                "{loc} பகுதியில் 18 மணி நேரத்திற்கும் மேலாக மின்சாரம் இல்லை. மருத்துவமனை மற்றும் முதியவர்கள் பாதிக்கப்பட்டுள்ளனர்.",
            ],
            "tanglish": [
                "{loc} la 18 hours ah current illa, dialysis clinic and old people romba suffer aaguraanga.",
            ],
            "hi": [
                "{loc} में 18 घंटे से बिजली गुल है जिससे क्लिनिक और बुजुर्ग मरीजों को दिक्कत हो रही है।",
            ],
            "te": [
                "{loc} లో 18 గంటలుగా కరెంట్ లేదు, క్లినిక్ మరియు రోగులు ఇబ్బంది పడుతున్నారు.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Frequent voltage fluctuations in {loc} every evening between 7 PM and 10 PM are damaging household appliances.",
                "Twelve street lights along {loc} main road have been non-functional for 10 days, making the stretch dark at night.",
            ],
            "ta": [
                "{loc} பிரதான சாலையில் கடந்த 10 நாட்களாக தெருவிளக்குகள் எரியவில்லை.",
            ],
            "tanglish": [
                "{loc} main road la 10 days ah street light eriyala, night time la romba dark ah iruku.",
            ],
            "hi": [
                "{loc} मुख्य सड़क पर 10 दिनों से स्ट्रीट लाइट बंद पड़ी हैं।",
            ],
            "te": [
                "{loc} మెయిన్ రోడ్డులో 10 రోజులుగా వీధి దీపాలు వెలగడం లేదు.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "There is no sparking or power cut, just requesting replacement of a rusted padlock on the EB meter box at {loc}.",
                "Seeking tariff category clarification on my commercial shop electricity bill in {loc}; power supply is normal.",
            ],
            "ta": [
                "{loc} பகுதியில் மின்சாரத் தடை ஏதும் இல்லை; மீட்டர் பெட்டி பூட்டை மட்டும் மாற்ற வேண்டும்.",
            ],
            "tanglish": [
                "{loc} la current problem ethuvum illa, EB meter box door lock mattum loose ah iruku, replace pannunga.",
            ],
            "hi": [
                "{loc} में बिजली कटौती नहीं है, बस मीटर बॉक्स का ताला बदलने का अनुरोध है।",
            ],
            "te": [
                "{loc} లో కరెంట్ సమస్య లేదు, మీటర్ బాక్స్ తాళం మార్చాలి అంతే.",
            ],
        },
    ],
    "Roads and Infrastructure": [
        {
            "urgency": "Critical",
            "en": [
                "A massive 6-foot sinkhole opened up in the middle of {loc} arterial road; two motorcycles already fell in this morning.",
                "Retaining wall of the stormwater bridge at {loc} collapsed after heavy rain, creating an immediate collapse hazard for buses.",
            ],
            "ta": [
                "{loc} பிரதான சாலையின் நடுவே 6 அடி ஆழ பள்ளம் ஏற்பட்டுள்ளது; இன்று காலை இரண்டு இருசக்கர வாகனங்கள் விழுந்து விபத்து ஏற்பட்டது.",
            ],
            "tanglish": [
                "{loc} main road naduvula periya sinkhole vizhunthuruku, morning rendu bike ulla vizhunthuduchu, udane barricade podunga!",
            ],
            "hi": [
                "{loc} मुख्य सड़क के बीच में 6 फीट गहरा गड्ढा धंस गया है, दो मोटरसाइकिल गिर चुकी हैं।",
            ],
            "te": [
                "{loc} ప్రధాన రహదారి మధ్యలో పెద్ద గుంత పడింది, బైకులు పడిపోయాయి.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Deep waterlogged potholes outside {loc} hospital gate are blocking ambulances and causing daily two-wheeler skids.",
                "Broken concrete slab over the stormwater drain at {loc} bus stop has exposed sharp iron rods injuring commuters.",
            ],
            "ta": [
                "{loc} மருத்துவமனை வாசலில் பெரிய குழிகள் உள்ளதால் ஆம்புலன்ஸ் செல்ல முடியாமல் தினமும் விபத்துகள் நடக்கின்றன.",
            ],
            "tanglish": [
                "{loc} hospital gate munnadi full ah potholes and waterlogging, ambulance kooda slow ah poguthu, daily bike skid aaguthu.",
            ],
            "hi": [
                "{loc} अस्पताल के बाहर गहरे गड्ढों से एंबुलेंस रुक रही हैं और रोज वाहन फिसल रहे हैं।",
            ],
            "te": [
                "{loc} ఆసుపత్రి గేటు ముందు లోతైన గుంతల వల్ల అంబులెన్స్‌లకు ఆటంకం కలుగుతోంది.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Uneven road milling and un-tarred patches on {loc} 4th street for 3 weeks are causing heavy dust and traffic congestion.",
                "Faded zebra crossing and missing speed breaker warning sign near {loc} college junction.",
            ],
            "ta": [
                "{loc} 4வது தெருவில் சாலை போடப்படாமல் குண்டும் குழியுமாக உள்ளதால் தூசி மற்றும் போக்குவரத்து நெரிசல் ஏற்படுகிறது.",
            ],
            "tanglish": [
                "{loc} 4th street la road patch work mudikama vittutaanga 3 weeks ah, dust romba athigama iruku.",
            ],
            "hi": [
                "{loc} की चौथी गली में तीन हफ्ते से सड़क की मरम्मत अधूरी है जिससे धूल उड़ रही है।",
            ],
            "te": [
                "{loc} 4వ వీధిలో 3 వారాలుగా రోడ్డు మరమ్మతులు పూర్తికాలేదు.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "Requesting repainting of lane markings and a new street name signboard at {loc} park corner. Road surface is in good condition.",
                "No damage to the road, just asking to trim overhanging tree branches touching the footpath sign in {loc}.",
            ],
            "ta": [
                "{loc} பூங்கா அருகே தெருப் பெயர் பலகை புதிதாக வைக்க வேண்டுகிறோம். சாலையில் சேதம் ஏதும் இல்லை.",
            ],
            "tanglish": [
                "{loc} park corner la street name board mattum fade aayiduchu, pudhusa vainga, road nalla thaan iruku.",
            ],
            "hi": [
                "{loc} पार्क के पास नया स्ट्रीट नेम बोर्ड लगाने का अनुरोध है, सड़क ठीक है।",
            ],
            "te": [
                "{loc} పార్క్ దగ్గర కొత్త వీధి పేరు బోర్డు పెట్టండి, రోడ్డు బాగానే ఉంది.",
            ],
        },
    ],
    "Sanitation": [
        {
            "urgency": "Critical",
            "en": [
                "Overflowing raw sewage and medical waste dumped behind {loc} primary school is flooding the playground and making children nauseous.",
                "Blocked main sewer line at {loc} has pushed human waste back into 15 ground-floor homes, creating an acute biohazard.",
            ],
            "ta": [
                "{loc} தொடக்கப்பள்ளி பின்புறம் கழிவுநீர் மற்றும் மருத்துவக் கழிவுகள் வழிந்தோடுகிறது. குழந்தைகள் உடல்நலம் பாதிக்கப்படுகிறது.",
            ],
            "tanglish": [
                "{loc} school pinadi raw sewage and hospital waste overflow aaguthu, pasanga playground full ah drainage water!",
            ],
            "hi": [
                "{loc} प्राइमरी स्कूल के पीछे गंदा सीवर और मेडिकल कचरा बह रहा है, बच्चों की तबीयत बिगड़ रही है।",
            ],
            "te": [
                "{loc} స్కూల్ వెనుక మురుగునీరు మరియు మెడికల్ వ్యర్థాలు పొంగిపొర్లుతున్నాయి.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Garbage has not been collected in {loc} for 9 days; rotting heaps are blocking half the lane and breeding mosquitoes.",
                "Manhole cover is missing on {loc} market road with foul sewage overflowing onto the pedestrian walkway.",
            ],
            "ta": [
                "{loc} பகுதியில் 9 நாட்களாக குப்பை அள்ளப்படவில்லை; கொசுத் தொல்லை மற்றும் துர்நாற்றம் தாங்க முடியவில்லை.",
            ],
            "tanglish": [
                "{loc} la 9 days ah garbage lorry varala, road full ah kuppai, manhole cover vera illa, romba mosama iruku.",
            ],
            "hi": [
                "{loc} में 9 दिनों से कचरा नहीं उठा है और मैनहोल का ढक्कन भी गायब है।",
            ],
            "te": [
                "{loc} లో 9 రోజులుగా చెత్త తీయలేదు, మ్యాన్‌హోల్ మూత కూడా లేదు.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Public dustbin at {loc} bus stand is broken and overflowing every afternoon; needs replacement with a covered bin.",
                "Stormwater drain in {loc} east lane is silted up and needs desilting before monsoon.",
            ],
            "ta": [
                "{loc} பேருந்து நிலையத்தில் உள்ள குப்பைத் தொட்டி உடைந்துள்ளது, புதிய மூடிய குப்பைத் தொட்டி வைக்கவும்.",
            ],
            "tanglish": [
                "{loc} bus stand dustbin udanjiruku, afternoon la kuppai veliya kottuthu, replace pannunga.",
            ],
            "hi": [
                "{loc} बस स्टैंड का कूड़ेदान टूट गया है, कृपया नया ढक्कन वाला कूड़ेदान लगवाएं।",
            ],
            "te": [
                "{loc} బస్టాండ్ వద్ద చెత్తబుట్ట పగిలిపోయింది, కొత్తది ఏర్పాటు చేయండి.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "No overflow or blockage, simply requesting an extra green bin for segregated dry waste at {loc} apartment gate.",
                "Asking for the weekly sweeping schedule chart to be displayed on the {loc} ward notice board.",
            ],
            "ta": [
                "{loc} அடுக்குமாடி குடியிருப்பு வாசலில் உலர் குப்பைக்காக கூடுதல் பச்சைத் தொட்டி வைக்க வேண்டுகிறோம்.",
            ],
            "tanglish": [
                "{loc} gate la dry waste ku oru extra green bin kudunga, drainage problem ethuvum illa.",
            ],
            "hi": [
                "{loc} के पास सूखे कचरे के लिए एक अतिरिक्त हरा डस्टबिन रखने का अनुरोध है।",
            ],
            "te": [
                "{loc} వద్ద పొడి చెత్త కోసం అదనపు గ్రీన్ బిన్ ఇవ్వగలరు.",
            ],
        },
    ],
    "Public Health": [
        {
            "urgency": "Critical",
            "en": [
                "Sudden outbreak of severe fever and dengue symptoms in {loc}; 14 residents including pregnant women hospitalized in 48 hours.",
                "Food poisoning outbreak after contaminated water and spoiled mid-day meal at {loc} hostel; 20 students vomiting and dehydrated.",
            ],
            "ta": [
                "{loc} பகுதியில் கடந்த 48 மணி நேரத்தில் 14 பேருக்கு டெங்கு காய்ச்சல் அறிகுறி ஏற்பட்டு மருத்துவமனையில் அனுமதிக்கப்பட்டுள்ளனர். உடனடி மருத்துவ முகாம் தேவை.",
            ],
            "tanglish": [
                "{loc} la 48 hours la 14 perukku dengue fever vanthu hospital la admit aayirukaanga, pregnant ladies kooda affected, urgent medical camp podunga!",
            ],
            "hi": [
                "{loc} में 48 घंटे के भीतर डेंगू बुखार के 14 मरीज अस्पताल में भर्ती हुए हैं, तुरंत मेडिकल कैंप की जरूरत है।",
            ],
            "te": [
                "{loc} లో 48 గంటల్లో 14 మంది డెంగ్యూ జ్వరంతో ఆసుపత్రిలో చేరారు, తక్షణ వైద్య శిబిరం అవసరం.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Primary Health Centre in {loc} has been out of anti-rabies vaccine and insulin stock for 5 days, turning away elderly patients.",
                "Heavy mosquito breeding in stagnant water around {loc} maternity ward; 6 malaria cases reported this week.",
            ],
            "ta": [
                "{loc} ஆரம்ப சுகாதார நிலையத்தில் 5 நாட்களாக நாய்க்கடி தடுப்பூசி மற்றும் இன்சுலின் மருந்து இல்லை.",
            ],
            "tanglish": [
                "{loc} PHC hospital la 5 days ah insulin and rabies injection stock illa, patients thirumbi poraanga.",
            ],
            "hi": [
                "{loc} प्राथमिक स्वास्थ्य केंद्र में 5 दिनों से रेबीज वैक्सीन और इंसुलिन उपलब्ध नहीं है।",
            ],
            "te": [
                "{loc} ప్రాథమిక ఆరోగ్య కేంద్రంలో 5 రోజులుగా ఇన్సులిన్ మరియు టీకాలు లేవు.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Fogging has not been done in {loc} for over a month despite rising mosquito nuisance in the evenings.",
                "Pharmacy near {loc} market is allegedly selling expired cough syrups; please conduct an inspection.",
            ],
            "ta": [
                "{loc} பகுதியில் ஒரு மாதமாக கொசு மருந்து அடிக்கப்படவில்லை. மாலையில் கொசுத் தொல்லை அதிகமாக உள்ளது.",
            ],
            "tanglish": [
                "{loc} la one month ah mosquito fogging pannala, evening aana romba mosquitos varuthu.",
            ],
            "hi": [
                "{loc} में एक महीने से मच्छर मारने की फॉगिंग नहीं हुई है।",
            ],
            "te": [
                "{loc} లో నెల రోజులుగా దోమల ఫాగింగ్ చేయలేదు.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "There is no disease outbreak; requesting dates for the upcoming routine child immunization camp at {loc} community hall.",
                "Need a duplicate copy of my vaccination certificate issued at {loc} health centre last year.",
            ],
            "ta": [
                "{loc} சுகாதார நிலையத்தில் கடந்த ஆண்டு போடப்பட்ட தடுப்பூசி சான்றிதழ் நகல் வேண்டும்.",
            ],
            "tanglish": [
                "{loc} health centre la last year potta vaccine certificate duplicate copy venum, fever ethuvum illa.",
            ],
            "hi": [
                "{loc} स्वास्थ्य केंद्र से पिछले साल के टीकाकरण प्रमाणपत्र की डुप्लीकेट कॉपी चाहिए।",
            ],
            "te": [
                "{loc} ఆరోగ్య కేంద్రంలో గత ఏడాది వేసిన టీకా సర్టిఫికెట్ కాపీ కావాలి.",
            ],
        },
    ],
    "Police and Public Safety": [
        {
            "urgency": "Critical",
            "en": [
                "Armed gang fight and stone pelting happening right now near {loc} railway gate; commuters are trapped and injured.",
                "Gas cylinder leak and suspicious fire threat reported inside an abandoned warehouse next to {loc} apartments.",
            ],
            "ta": [
                "{loc} ரயில்வே கேட் அருகே இப்போது கும்பல் மோதல் மற்றும் கல்வீச்சு நடக்கிறது. பயணிகள் காயமடைந்துள்ளனர், உடனடியாக காவல்துறை வரவும்.",
            ],
            "tanglish": [
                "{loc} railway gate kitta ippo gang fight and stone pelting nadakuthu, people injured aayirukaanga, police udane vaanga!",
            ],
            "hi": [
                "{loc} रेलवे गेट के पास अभी हिंसक झड़प और पथराव हो रहा है, लोग घायल हैं, तुरंत पुलिस भेजें।",
            ],
            "te": [
                "{loc} రైల్వే గేట్ వద్ద ఇప్పుడే గొడవ మరియు రాళ్ల దాడి జరుగుతోంది, వెంటనే పోలీసులు రావాలి.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Repeated chain snatching and eve-teasing near {loc} girls high school between 4 PM and 6 PM; CCTV cameras are broken.",
                "Illegal late-night liquor sale and rowdy nuisance outside {loc} bus terminus threatening women commuters.",
            ],
            "ta": [
                "{loc} மகளிர் பள்ளி அருகே மாலை நேரத்தில் தொடர் சங்கிலி பறிப்பு மற்றும் பெண்கள் கேலி செய்யப்படுகிறார்கள். சிசிடிவி கேமரா வேலை செய்யவில்லை.",
            ],
            "tanglish": [
                "{loc} girls school kitta evening 4 to 6 pm daily chain snatching and eve teasing nadakuthu, CCTV work aagala.",
            ],
            "hi": [
                "{loc} गर्ल्स स्कूल के पास शाम को रोज चेन स्नेचिंग और छेड़छाड़ की घटनाएं हो रही हैं।",
            ],
            "te": [
                "{loc} బాలికల పాఠశాల వద్ద సాయంత్రం చైన్ స్నాచింగ్ మరియు వేధింపులు జరుగుతున్నాయి.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Unregulated loud DJ music past 11:30 PM at {loc} marriage hall is disturbing elderly residents and students preparing for exams.",
                "Abandoned rusted car parked for 2 months on {loc} narrow lane is blocking emergency access.",
            ],
            "ta": [
                "{loc} திருமண மண்டபத்தில் இரவு 11:30 மணிக்கு மேல் அதிக சத்தத்துடன் ஒலிபெருக்கி போடுவதால் முதியவர்கள் மற்றும் மாணவர்கள் பாதிக்கப்படுகின்றனர்.",
            ],
            "tanglish": [
                "{loc} marriage hall la night 11:30 mela loud DJ sound poduraanga, exam padikira students and elders disturb aaguraanga.",
            ],
            "hi": [
                "{loc} मैरिज हॉल में रात 11:30 बजे के बाद तेज डीजे बजने से छात्रों और बुजुर्गों को परेशानी हो रही है।",
            ],
            "te": [
                "{loc} ఫంక్షన్ హాల్‌లో రాత్రి 11:30 తర్వాత పెద్ద శబ్దంతో డీజే పెడుతున్నారు.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "No crime or emergency occurred; requesting police verification status update for my passport application in {loc}.",
                "Seeking permission letter for a peaceful morning senior-citizen walkathon in {loc} park next Sunday.",
            ],
            "ta": [
                "{loc} காவல் நிலையத்தில் பாஸ்போர்ட் சரிபார்ப்பு நிலை குறித்து தகவல் அறிய விரும்புகிறேன். எந்த அவசரப் புகாரும் இல்லை.",
            ],
            "tanglish": [
                "{loc} police station la passport verification status mattum check pannanum, entha complaint um illa.",
            ],
            "hi": [
                "{loc} थाने में पासपोर्ट पुलिस वेरिफिकेशन की स्थिति जानने के लिए अनुरोध है।",
            ],
            "te": [
                "{loc} పోలీస్ స్టేషన్‌లో పాస్‌పోర్ట్ వెరిఫికేషన్ స్టేటస్ తెలుసుకోవాలనుకుంటున్నాను.",
            ],
        },
    ],
    "Revenue and Land Records": [
        {
            "urgency": "Critical",
            "en": [
                "Illegal bulldozer demolition of a widow's hut and boundary wall happening right now on disputed poramboke land in {loc} without court notice.",
            ],
            "ta": [
                "{loc} பகுதியில் நீதிமன்ற நோட்டீஸ் இன்றி ஒரு விதவையின் வீட்டை இப்போது புல்டோசர் வைத்து சட்டவிரோதமாக இடிக்கிறார்கள். உடனடி தலையீடு தேவை.",
            ],
            "tanglish": [
                "{loc} la court notice illama oru widow veeta ippo bulldozer vechu illegal ah idikiraanga, revenue officer udane stop pannunga!",
            ],
            "hi": [
                "{loc} में बिना किसी नोटिस के एक विधवा के घर को अभी बुलडोजर से अवैध रूप से गिराया जा रहा है।",
            ],
            "te": [
                "{loc} లో కోర్టు నోటీసు లేకుండా ఒక వితంతువు ఇంటిని అక్రమంగా కూల్చివేస్తున్నారు.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "Fraudulent double registration and forged patta transfer detected on our ancestral agricultural land in {loc}; urgent freeze needed.",
                "Encroachment of the public lake bund and storm channel in {loc} by a private builder is blocking flood drainage.",
            ],
            "ta": [
                "{loc} பகுதியில் எங்கள் பூர்வீக நிலத்திற்கு போலி ஆவணங்கள் மூலம் இரட்டைப் பதிவு மற்றும் பட்டா மாற்றம் செய்யப்பட்டுள்ளது.",
            ],
            "tanglish": [
                "{loc} la enga land ku fake document vechu patta transfer pannitaanga, udane freeze pannunga!",
            ],
            "hi": [
                "{loc} में हमारी पुश्तैनी जमीन का फर्जी पट्टा और दोहरा रजिस्ट्रेशन कर दिया गया है, तुरंत रोक लगाएं।",
            ],
            "te": [
                "{loc} లో మా పూర్వీకుల భూమికి నకిలీ పట్టా మార్పిడి జరిగింది, వెంటనే నిలిపివేయండి.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Patta name transfer application submitted 4 months ago at {loc} taluk office is still pending despite all documents verified.",
                "Discrepancy of 200 sq ft in FMB sketch measurement for survey number 142 in {loc}; requesting re-survey.",
            ],
            "ta": [
                "{loc} தாலுகா அலுவலகத்தில் 4 மாதங்களுக்கு முன்பு விண்ணப்பித்த பட்டா பெயர் மாற்றம் இன்னும் நிலுவையில் உள்ளது.",
            ],
            "tanglish": [
                "{loc} taluk office la 4 months munnadi apply panna patta name transfer innum pending ah iruku.",
            ],
            "hi": [
                "{loc} तहसील कार्यालय में 4 महीने पहले दिया गया पट्टा नाम ट्रांसफर आवेदन अभी तक लंबित है।",
            ],
            "te": [
                "{loc} తహసీల్దార్ కార్యాలయంలో 4 నెలల క్రితం పెట్టిన పట్టా మార్పు దరఖాస్తు ఇంకా పెండింగ్‌లో ఉంది.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "Requesting a certified digital copy of the chitta and adangal extract for my plot in {loc} for bank loan documentation.",
                "Minor spelling correction in father's initial on the income certificate issued at {loc} e-Sevai centre.",
            ],
            "ta": [
                "{loc} பகுதியில் உள்ள எனது நிலத்தின் சிட்டா மற்றும் அடங்கல் நகல் வங்கிக் கடனுக்காக தேவைப்படுகிறது.",
            ],
            "tanglish": [
                "{loc} plot ku chitta adangal certified copy venum bank loan ku, urgent illa normal process thaan.",
            ],
            "hi": [
                "{loc} की जमीन के लिए बैंक लोन हेतु खसरा-खतौनी की प्रमाणित प्रति चाहिए।",
            ],
            "te": [
                "{loc} స్థలం కోసం బ్యాంకు లోన్ నిమిత్తం అడంగల్ కాపీ కావాలి.",
            ],
        },
    ],
    "Public Transport": [
        {
            "urgency": "Critical",
            "en": [
                "Brakes failed on MTC route 21G bus near {loc} signal; bus mounted the divider and passengers are injured inside.",
                "Overcrowded school special bus in {loc} has broken rear door lock and students are hanging on the footboard in heavy traffic.",
            ],
            "ta": [
                "{loc} சிக்னல் அருகே அரசுப் பேருந்தின் பிரேக் பழுதாகி தடுப்பில் மோதியதில் பயணிகள் காயமடைந்துள்ளனர். உடனடி உதவி தேவை.",
            ],
            "tanglish": [
                "{loc} signal kitta MTC bus brake fail aagi divider la idichiduchu, passengers injured, ambulance and depot team vaanga!",
            ],
            "hi": [
                "{loc} सिग्नल के पास सरकारी बस का ब्रेक फेल हो गया और यात्री घायल हो गए हैं, तुरंत मदद भेजें।",
            ],
            "te": [
                "{loc} సిగ్నల్ వద్ద బస్సు బ్రేకులు ఫెయిల్ అయి ప్రమాదం జరిగింది, ప్రయాణికులు గాయపడ్డారు.",
            ],
        },
        {
            "urgency": "High",
            "en": [
                "All morning buses on route 47A via {loc} have been cancelled for 4 days, stranding hundreds of hospital workers and college students.",
                "Bus shelter roof at {loc} terminal is rusted and partially collapsed, posing a falling hazard in the wind.",
            ],
            "ta": [
                "{loc} வழியாகச் செல்லும் 47A காலை நேரப் பேருந்துகள் 4 நாட்களாக ரத்து செய்யப்பட்டுள்ளதால் மாணவர்கள் மற்றும் மருத்துவமனை ஊழியர்கள் தவிக்கின்றனர்.",
            ],
            "tanglish": [
                "{loc} vazhiya pora 47A morning bus 4 days ah cancel pannitaanga, students and hospital staff romba kashtapadraanga.",
            ],
            "hi": [
                "{loc} से गुजरने वाली सुबह की सभी बसें 4 दिनों से रद्द हैं, छात्र और अस्पताल कर्मचारी फंसे हुए हैं।",
            ],
            "te": [
                "{loc} మీదుగా వెళ్లే ఉదయం బస్సులు 4 రోజులుగా రద్దు చేయబడ్డాయి, విద్యార్థులు ఇబ్బంది పడుతున్నారు.",
            ],
        },
        {
            "urgency": "Medium",
            "en": [
                "Buses frequently skip the {loc} stop during peak hours between 8 AM and 9:30 AM, forcing commuters to wait over 45 minutes.",
                "Electronic ticket machine on route 19B is malfunctioning and conductor is unable to issue digital pass receipts.",
            ],
            "ta": [
                "{loc} பேருந்து நிறுத்தத்தில் காலை 8 முதல் 9:30 மணி வரை பேருந்துகள் நிற்காமல் செல்வதால் 45 நிமிடம் காத்திருக்க வேண்டியுள்ளது.",
            ],
            "tanglish": [
                "{loc} stop la morning peak hours la bus nikkama poguthu, 45 minutes wait panna vendiyatha iruku.",
            ],
            "hi": [
                "{loc} स्टॉप पर सुबह व्यस्त समय में बसें नहीं रुकती हैं, यात्रियों को 45 मिनट इंतजार करना पड़ता है।",
            ],
            "te": [
                "{loc} స్టాప్‌లో ఉదయం రద్దీ సమయంలో బస్సులు ఆగడం లేదు.",
            ],
        },
        {
            "urgency": "Low",
            "en": [
                "No service disruption; requesting a printed timetable board to be installed at {loc} bus bay for new commuters.",
                "Suggestion to add a senior citizen priority seat sticker inside route 5C buses serving {loc}.",
            ],
            "ta": [
                "{loc} பேருந்து நிறுத்தத்தில் பயணிகள் வசதிக்காக நேர அட்டவணை பலகை வைக்க வேண்டுகிறோம்.",
            ],
            "tanglish": [
                "{loc} bus stop la bus timing board mattum vecha nalla irukum, bus service ellam regular ah thaan varuthu.",
            ],
            "hi": [
                "{loc} बस स्टॉप पर समय सारणी का बोर्ड लगाने का सुझाव है, बस सेवा सामान्य है।",
            ],
            "te": [
                "{loc} బస్ స్టాప్ వద్ద బస్సు టైమింగ్ బోర్డు పెట్టగలరు, బస్సులు బాగానే వస్తున్నాయి.",
            ],
        },
    ],
}

# Ambiguous cross-domain petitions (still have primary ground-truth department + urgency)
AMBIGUOUS_CASES: list[dict[str, Any]] = [
    {
        "department": "Sanitation",
        "urgency": "High",
        "text": "Stagnant drain water has flooded the {loc} street and mosquitoes are everywhere, making it hard to walk to the bus stop.",
    },
    {
        "department": "Electricity",
        "urgency": "Critical",
        "text": "Flooded pothole at {loc} has a submerged broken street light cable sparking in the water near pedestrians.",
    },
    {
        "department": "Roads and Infrastructure",
        "urgency": "High",
        "text": "Water pipeline repair team dug up {loc} main road 2 weeks ago and left a deep open trench without barricades, blocking buses.",
    },
    {
        "department": "Water Supply",
        "urgency": "High",
        "text": "Sewage pipe leak is seeping into the {loc} overhead drinking water tank, causing foul smell and stomach illness.",
    },
    {
        "department": "Public Health",
        "urgency": "High",
        "text": "Uncollected garbage and open drain behind {loc} clinic has caused 8 dengue cases this week.",
    },
    {
        "department": "Police and Public Safety",
        "urgency": "High",
        "text": "Broken street lights on {loc} subway stretch have led to 3 mugging incidents this week.",
    },
]

# Emotional-but-low-risk & calm-but-critical variations
EMOTIONAL_LOW_WRAPPERS = [
    "URGENT PLEASE HELP IMMEDIATELY!! This is ruining my life and nobody cares! ",
    "EMERGENCY!! I am begging the authorities to act RIGHT NOW, this is totally unacceptable! ",
    "Romba tension ah iruku!! Please udane paarunga!! ",
]

CALM_CRITICAL_PREFIXES = [
    "For your kind information and immediate technical intervention: ",
    "Respectfully bringing to the notice of the concerned officer: ",
]

NEGATION_LOW_ADDONS = [
    " Note: there is no fire, no injury, and no danger to life.",
    " Everything is safe and working; this is not an emergency.",
]

TYPO_MAP = {
    "water": "watr",
    "electricity": "electrcity",
    "transformer": "tansformer",
    "potholes": "pothols",
    "hospital": "hospitl",
    "drainage": "dranage",
    "school": "schol",
    "broken": "brokn",
    "leaking": "leking",
    "garbage": "garbge",
    "immediately": "immediatly",
    "mosquitoes": "mosqitos",
    "certificate": "certifcate",
    "ambulance": "ambulnce",
}


def inject_typos(text: str, rng: random.Random, prob: float = 0.35) -> str:
    words = text.split(" ")
    out = []
    for w in words:
        lw = w.lower().strip(".,!?")
        if lw in TYPO_MAP and rng.random() < prob:
            rep = TYPO_MAP[lw]
            if w[0].isupper():
                rep = rep.capitalize()
            out.append(rep + (w[-1] if w[-1] in ".,!?" else ""))
        else:
            out.append(w)
    return " ".join(out)


def paraphrase_en(text: str, rng: random.Random) -> str:
    swaps = [
        ("for the past", "since the last"),
        ("near ", "close to "),
        ("requesting ", "kindly asking for "),
        ("Requesting ", "Kindly asking for "),
        ("immediately", "at the earliest"),
        ("affecting ", "impacting "),
        ("broken ", "damaged "),
        ("residents ", "citizens "),
        ("commuters ", "daily travellers "),
    ]
    res = text
    rng.shuffle(swaps)
    for a, b in swaps[:2]:
        if a in res:
            res = res.replace(a, b, 1)
    prefixes = [
        "",
        "Respected Sir/Madam, ",
        "Citizen complaint: ",
        "To the Ward Officer, ",
        "Kindly look into this issue: ",
    ]
    suffixes = [
        "",
        " Please resolve soon.",
        " Need quick update.",
        " Thank you.",
    ]
    return f"{rng.choice(prefixes)}{res}{rng.choice(suffixes)}".strip()


def generate_dataset(target_count: int = 1000, seed: int = SEED) -> pd.DataFrame:
    rng = random.Random(seed)
    rows: list[dict[str, Any]] = []
    incident_counter = 1
    petition_counter = 1
    base_date = date(2026, 10, 1)

    # Generate balanced incidents across all 8 departments
    # ~360 incidents * ~2-3 petitions per incident -> ~1000 petitions
    while len(rows) < target_count:
        for dept in DEPARTMENTS:
            if len(rows) >= target_count:
                break
            scenario = rng.choice(SCENARIOS[dept])
            urgency = scenario["urgency"]
            loc = rng.choice(LOCATIONS)
            inc_id = f"INC-{incident_counter:04d}"
            incident_counter += 1
            inc_date = base_date + timedelta(days=rng.randint(0, 70))
            status = rng.choice(STATUSES)

            # Decide how many petitions belong to this incident (1 to 4, creating intentional duplicates/paraphrases)
            n_variants = rng.choices([1, 2, 3, 4], weights=[0.25, 0.35, 0.25, 0.15])[0]

            # Build candidate pool across prioritised languages (en, ta, tanglish, hi, te)
            lang_choices = rng.choices(
                ["en", "ta", "tanglish", "hi", "te"],
                weights=[0.42, 0.22, 0.24, 0.06, 0.06],
                k=n_variants,
            )

            for v_idx, lang in enumerate(lang_choices):
                if len(rows) >= target_count:
                    break
                pool = scenario.get(lang) or scenario["en"]
                raw_text = rng.choice(pool).format(loc=loc)

                # Apply realistic variations
                if lang == "en" and v_idx > 0:
                    raw_text = paraphrase_en(raw_text, rng)
                if lang in ("en", "tanglish") and rng.random() < 0.28:
                    raw_text = inject_typos(raw_text, rng, prob=0.4)

                # Emotional low-urgency or calm critical-urgency
                if urgency == "Low" and rng.random() < 0.22:
                    raw_text = rng.choice(EMOTIONAL_LOW_WRAPPERS) + raw_text + rng.choice(NEGATION_LOW_ADDONS)
                elif urgency == "Critical" and rng.random() < 0.18 and lang == "en":
                    raw_text = rng.choice(CALM_CRITICAL_PREFIXES) + raw_text

                sub_date = inc_date + timedelta(days=rng.randint(0, 2))
                rows.append(
                    {
                        "petition_id": f"PET-{petition_counter:04d}",
                        "incident_id": inc_id,
                        "text": raw_text,
                        "language": lang,
                        "department": dept,
                        "urgency": urgency,
                        "location": loc,
                        "submission_date": sub_date.isoformat(),
                        "resolution_status": status,
                    }
                )
                petition_counter += 1

        # Inject an ambiguous cross-domain incident periodically
        if len(rows) < target_count and rng.random() < 0.35:
            amb = rng.choice(AMBIGUOUS_CASES)
            loc = rng.choice(LOCATIONS)
            inc_id = f"INC-{incident_counter:04d}"
            incident_counter += 1
            inc_date = base_date + timedelta(days=rng.randint(0, 70))
            status = rng.choice(STATUSES)
            text = paraphrase_en(amb["text"].format(loc=loc), rng)
            rows.append(
                {
                    "petition_id": f"PET-{petition_counter:04d}",
                    "incident_id": inc_id,
                    "text": text,
                    "language": "en",
                    "department": amb["department"],
                    "urgency": amb["urgency"],
                    "location": loc,
                    "submission_date": inc_date.isoformat(),
                    "resolution_status": status,
                }
            )
            petition_counter += 1

    df = pd.DataFrame(rows[:target_count])

    # Stratified grouped 70/15/15 split by incident_id & department to prevent leakage
    inc_meta = df.groupby("incident_id")["department"].first().reset_index()
    train_incs, val_incs, test_incs = set(), set(), set()

    for dept in DEPARTMENTS:
        dept_incs = inc_meta[inc_meta["department"] == dept]["incident_id"].tolist()
        rng.shuffle(dept_incs)
        n = len(dept_incs)
        n_train = max(1, int(round(0.70 * n)))
        n_val = max(1, int(round(0.15 * n)))
        train_incs.update(dept_incs[:n_train])
        val_incs.update(dept_incs[n_train : n_train + n_val])
        test_incs.update(dept_incs[n_train + n_val :])

    def assign_split(inc_id: str) -> str:
        if inc_id in train_incs:
            return "train"
        if inc_id in val_incs:
            return "val"
        return "test"

    df["split"] = df["incident_id"].map(assign_split)
    return df


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "data"
    out_dir.mkdir(parents=True, exist_ok=True)
    df = generate_dataset(target_count=1000, seed=SEED)
    csv_path = out_dir / "petitions.csv"
    df.to_csv(csv_path, index=False, encoding="utf-8-sig")

    summary = {
        "total_petitions": len(df),
        "unique_incidents": int(df["incident_id"].nunique()),
        "splits": df["split"].value_counts().to_dict(),
        "departments": df["department"].value_counts().to_dict(),
        "urgencies": df["urgency"].value_counts().to_dict(),
        "languages": df["language"].value_counts().to_dict(),
    }
    (out_dir / "dataset_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
