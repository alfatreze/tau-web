#!/bin/sh
# Builds the website's library engine (library-engine/) to public/engine/library.wasm, with the list of what is in it.
#   tools/build-library.sh [TAU_OMEGA_CHECKOUT]      default: the published version is cloned from GitHub
# Two changes to Tau Omega's code: the number of the running program, used in temporary file names, does not exist in a browser, so it is 0;
# and a cover picture that cannot be read is left out (library-engine reports it) where Omega stops.
set -eu
cd "$(dirname "$0")/../library-engine"
REV=1cb895fa2a18f099de41f49a3772ed5aa842e5e9; FROM=${1:-https://github.com/alfatreze/Tau-Omega}
if [ "$(cat vendor/REV 2>/dev/null || true)" != "$REV 2" ]; then
  mkdir -p vendor; [ -d vendor/tau-omega ] || git clone -q --no-checkout "$FROM" vendor/tau-omega
  git -C vendor/tau-omega checkout -q -f "$REV"
  for f in sync/execute.rs sync/verified_copy.rs; do sed -i.orig 's/std::process::id()/0/' "vendor/tau-omega/crates/tau-core/src/$f"; rm "vendor/tau-omega/crates/tau-core/src/$f.orig"; done
  for f in sync/execute.rs sync/covers.rs; do F="vendor/tau-omega/crates/tau-core/src/$f"; [ "$(grep -c "^        write_art_sidecar(item)?;" "$F")" = 1 ] || { echo "$f: the cover line is not where it was"; exit 1; }; sed -i.orig 's/^        write_art_sidecar(item)?;/        let _ = write_art_sidecar(item);/' "$F"; rm "$F.orig"; done
  echo "$REV 2" > vendor/REV
fi
CARGO_ENCODED_RUSTFLAGS="$(printf -- '--remap-path-prefix=%s=/engine\037--remap-path-prefix=%s=/build' "$PWD" "$HOME")"; export CARGO_ENCODED_RUSTFLAGS      # no folder names of the building computer inside
cargo build --release --locked --target wasm32-wasip1 & A=$!; cargo build --release --locked --target-dir target/native; wait $A
mkdir -p ../public/engine; cp target/wasm32-wasip1/release/tau-library-web.wasm ../public/engine/library.wasm
python3 ../tools/library-notices.py > ../public/engine/NOTICES.txt
ls -l ../public/engine
