# Gen 1 equipment fidelity audit

This page explains what the simulator models and what it approximates. Its simulated controls send no requests to real equipment. For actual connections, use the separate [live integration guide](LIVE_INTEGRATION.md) and check [reference rig compatibility](COMPATIBILITY.md).

## Physical Gen 1 details

On GPStar I, RX1/TX1 connects to the gateway and RX2/TX2 to the wand. The SW6 ribbon alarm is separate from the hose and lid detectors. The lid pogo pins carry LED power and data and detect the lid. The stock lid has four red lenses with 12 LEDs; the stock power cell has 13 LEDs. RGB lighting, smoke, a motorized cyclotron, and inner LEDs are optional. The simulator starts with stock visuals; its upgraded preview uses illustrative 15/36 counts, not a reading of your equipment.

Sources: [pack PCB](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/PACK_PCB.md), [Attenuator](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/ATTENUATOR.md), [Wi-Fi operation](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/WIRELESS_OPERATION.md), [cyclotron lid](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/CYCLOTRON_LID.md), [DIY pack](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/docs/DIY_PACK.md).

## What the simulator reproduces

- **Connection:** Wi-Fi loss, gateway power, and pack synchronization are separate. A reachable gateway can return empty status if it isn't synced. The watch blocks commands without equipment status.
- **Equipment state:** Pack and wand power, barrel, ribbon, lid, ramping, and operating mode have separate inputs. The simulator uses some upstream checks for stream selection; the real firmware decides availability. Era changes require an idle pack and wand.
- **Acknowledgement:** `A_VOLUME_SYNC` means the modeled pack reported its volume; an HTTP acknowledgement alone does not mean it did. The event log uses symbolic serial events, not byte-level packets or exact serial timing. Other simulated commands change only the local model.

Sources: [web handler](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Webhandler.h), [system](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/System.h), [serial implementation](https://github.com/GPStarTechnologies/GPStar-Core-Source/blob/1a5601b7aaacd6839ed4423051ddc08680303b44/source/Attenuator/include/Serial.h).

The cyclotron animation follows the reported state multiplier, not wand power level. The physical lens color is separate from on-screen warnings. The power-cell animation is a sequence, not a level meter. Animation timing, geometry, ramp duration, and alarm response are approximations, not hardware verification.
