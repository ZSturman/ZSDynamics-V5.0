#!/bin/bash
# Archive, export and upload Site Analytics to TestFlight (internal testing only).
# Uses an existing App Store Connect API key outside the repository:
#   ASC_KEY_ID, ASC_ISSUER_ID and ~/.appstoreconnect/private_keys/AuthKey_<ASC_KEY_ID>.p8 (or ASC_KEY_PATH).
# The App Store Connect app record for com.zacharysturman.portfolioanalytics must exist before upload.
set -euo pipefail
cd "$(dirname "$0")/.."
build_number="${BUILD_NUMBER:-1}"
if [[ ! "$build_number" =~ ^[1-9][0-9]*$ ]]; then echo 'BUILD_NUMBER must be a positive integer.' >&2; exit 2; fi
auth=(-allowProvisioningUpdates)
key_path=""
if [[ -n "${ASC_KEY_ID:-}" && -n "${ASC_ISSUER_ID:-}" ]]; then
  key_path="${ASC_KEY_PATH:-$HOME/.appstoreconnect/private_keys/AuthKey_${ASC_KEY_ID}.p8}"
  if [[ ! -f "$key_path" ]]; then echo 'ASC_KEY_PATH must point to the existing .p8 file.' >&2; exit 2; fi
  auth+=(-authenticationKeyPath "$key_path" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
fi
archive=build/AppStore/PortfolioAnalytics.xcarchive
export_path=build/AppStore/export
artifact="$export_path/Site Analytics.ipa"
case "${1:-archive}" in
  archive)
    xcodegen generate >/dev/null
    xcodebuild -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics -configuration Release \
      -destination 'generic/platform=iOS' -derivedDataPath build/DerivedData-ios -archivePath "$archive" \
      "CURRENT_PROJECT_VERSION=$build_number" "${auth[@]}" archive ;;
  export)
    rm -rf "$export_path"
    xcodebuild -exportArchive -archivePath "$archive" -exportPath "$export_path" \
      -exportOptionsPlist Support/ExportOptions-AppStore.plist "${auth[@]}" ;;
  validate|upload)
    if [[ -z "$key_path" ]]; then echo 'Set ASC_KEY_ID and ASC_ISSUER_ID (and ASC_KEY_PATH if not in the standard directory).' >&2; exit 2; fi
    if [[ ! -f "$artifact" ]]; then echo 'Archive and export first.' >&2; exit 2; fi
    API_PRIVATE_KEYS_DIR="$(dirname "$key_path")" xcrun altool "--${1}-app" --type ios \
      --file "$artifact" --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" ;;
  all)
    "$0" archive && "$0" export && "$0" validate && "$0" upload ;;
  *) echo 'Usage: BUILD_NUMBER=n bash scripts/testflight.sh archive|export|validate|upload|all' >&2; exit 2 ;;
esac
