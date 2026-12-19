# Third-party notices

BOT-A includes standalone portions of [Tokeny](https://github.com/tokeny-ai/tokeny), including conversation utilities, presentation layout and document tools. This repository contains the runtime sources and does not require a second checkout.

| Component | Distribution and notice |
| --- | --- |
| [Silero VAD](https://github.com/snakers4/silero-vad) | The Android app bundles the 16 kHz ONNX model with its [MIT license](mobile/android/app/src/main/assets/SILERO-LICENSE.txt). |
| [fflate](https://github.com/101arrowz/fflate) | Included in [office-core.cjs](server/src/office-core.cjs). Its MIT notice is preserved at the top of that file. |
| [React Native](https://github.com/facebook/react-native) | The mobile project is based on the React Native template. See [React Native MIT](licenses/React-Native-MIT.txt). |
| [Gradle](https://github.com/gradle/gradle) | The Android wrapper includes a JAR and launcher scripts. See the distribution [license](licenses/Gradle-Apache-2.0.txt) and [notice](licenses/Gradle-Notice.txt). |
| Android Open Source Project | The Android input drawable carries its own copyright and Apache 2.0 notice. |

Dependencies installed by npm, Gradle, CocoaPods and Docker retain their respective licenses. Hosted inference, speech, weather, search, maps and web results are external services. Supply your own credentials where required and review the applicable service and content terms before distributing results. No personal offline location dataset or server certificate is included.
