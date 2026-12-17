# make            build the engine and every game into build/web
# make games      just the games: code, maps and assets
# make <game>     one game, e.g. make yurikamome
# make test       check that every Quitness panel can be solved
# make serve      play at http://localhost:8000
# make publish    put build/web on GitHub Pages
GAMES   := the-quitness yurikamome
OUT     := build/web
TOOLS   := build/tools/Release
ENGINE  := engine/code
LCC     := $(TOOLS)/q3lcc
ASM     := $(TOOLS)/q3asm
NODE    := node

BG      := $(ENGINE)/game/bg_misc.c $(ENGINE)/game/bg_pmove.c $(ENGINE)/game/bg_slidemove.c shared/common/spawn.c shared/common/walk.c shared/common/train.c
LIB     := $(ENGINE)/game/bg_lib.c $(ENGINE)/qcommon/q_math.c $(ENGINE)/qcommon/q_shared.c
SERVER  := shared/server/g_main.c shared/server/g_train.c $(BG) $(LIB)
CLIENT  := shared/client/cg_main.c shared/client/cg_train.c $(BG) $(LIB)
UI      := shared/ui/ui_main.c $(LIB)
# this compiler looks for -I folders relative to each source file, and ours sit one or two folders deep
INCLUDE := $(foreach d,$(ENGINE)/qcommon $(ENGINE)/game shared/common shared/client,-I../$(d) -I../../$(d))

# game code beyond the shared core; each game also has map.mjs, assets.mjs and game.json
the-quitness_CLIENT := the-quitness/client.c the-quitness/puzzle.c
yurikamome_CLIENT   := yurikamome/client.c

.PHONY: all games engine test serve publish clean playtest $(GAMES)
all: engine games
games: $(GAMES) $(OUT)/index.html

engine: $(OUT)/ioquake3.js
$(OUT)/ioquake3.js:
	emcmake cmake -S engine -B build/engine -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_GAME_QVMS=OFF
	cmake --build build/engine
	mkdir -p $(OUT)
	cp build/engine/Release/ioquake3.js build/engine/Release/ioquake3.wasm $(OUT)/

$(LCC) $(ASM):
	cmake -S engine/cmake/tools -B build/tools -G Ninja -DCMAKE_BUILD_TYPE=Release -DSOURCE_DIR=$(CURDIR)/engine/code -DCMAKE_MODULE_PATH=$(CURDIR)/engine/cmake -DCMAKE_MINIMUM_REQUIRED_VERSION=3.25
	cmake --build build/tools

# $(1) output, $(2) define, $(3) sources (the file holding vmMain first), $(4) syscall table
define QVM
$(1): $(3) $(4) $(wildcard shared/*/*.h the-quitness/*.h) | $(LCC) $(ASM)
	@mkdir -p $(dir $(1)) build/qvm/$(1)
	@for f in $(3); do $(LCC) -D$(2) $(INCLUDE) -o build/qvm/$(1)/$$$$(basename $$$$f .c).asm $$$$f || exit 1; done
	@$(ASM) -o $(1) $(foreach f,$(3),build/qvm/$(1)/$(basename $(notdir $(f))).asm) $(4)
endef
$(eval $(call QVM,build/vm/qagame.qvm,QAGAME,$(SERVER),$(ENGINE)/game/g_syscalls.asm))
$(eval $(call QVM,build/vm/ui.qvm,UI,$(UI),$(ENGINE)/ui/ui_syscalls.asm))

# everything for one game: build/<game> is what goes in the .pk3
define GAME
$(call QVM,build/$(1)/vm/cgame.qvm,CGAME,$(CLIENT) $($(1)_CLIENT),$(ENGINE)/cgame/cg_syscalls.asm)

build/$(1)/.assets: $(1)/assets.mjs shared/tools/assetkit.mjs $(wildcard $(1)/signs/*.png shared/sounds/*.ogg shared/sounds/step/*.ogg) $(wildcard $(1)/*.txt) shared/default.cfg
	@mkdir -p build/$(1)
	cp shared/default.cfg $(wildcard $(1)/*.txt) build/$(1)/
	$(NODE) $(1)/assets.mjs build/$(1)
	@touch $$@

build/$(1)/maps/$(1).bsp: $(1)/map.mjs $(wildcard $(1)/*.json) shared/tools/mapkit.mjs shared/tools/mapc.mjs
	@mkdir -p build/$(1)/maps
	$(NODE) $(1)/map.mjs > build/$(1).map
	$(NODE) shared/tools/mapc.mjs build/$(1).map $$@

$(OUT)/$(1)/$(1).pk3: build/vm/qagame.qvm build/vm/ui.qvm build/$(1)/vm/cgame.qvm build/$(1)/.assets build/$(1)/maps/$(1).bsp
	@mkdir -p $(OUT)/$(1)
	@cp build/vm/*.qvm build/$(1)/vm/
	@cd build/$(1) && zip -q -9 -FS -r $(CURDIR)/$$@ . -x '.*'
	@ls -lh $$@ | awk '{print $$$$9, $$$$5}'

$(OUT)/$(1)/index.html: shared/web/index.html $(1)/game.json
	@mkdir -p $(OUT)/$(1)
	@cp shared/web/index.html $(1)/game.json $(OUT)/$(1)/

$(1): $(OUT)/$(1)/$(1).pk3 $(OUT)/$(1)/index.html
endef
$(foreach g,$(GAMES),$(eval $(call GAME,$(g))))

$(OUT)/index.html: shared/web/games.html shared/web/credits.html
	@mkdir -p $(OUT)
	cp $< $@
	cp shared/web/credits.html $(OUT)/

test:
	@mkdir -p build
	@cc -O2 -Wall -Wno-misleading-indentation the-quitness/test.c -o build/puzzletest
	@build/puzzletest the-quitness/panels.txt

playtest: games
	cp the-quitness/play.js $(OUT)/the-quitness/
	cp shared/web/shots.js $(OUT)/
	cp yurikamome/routes.js $(OUT)/yurikamome/
	@echo "open http://localhost:8000/the-quitness/ and run:  const t = await import('/the-quitness/play.js'); await t.playAll()"
	@echo "open http://localhost:8000/yurikamome/ and run:  const r = await import('/yurikamome/routes.js'); await r.all()"

serve:
	python3 -m http.server 8000 --bind 127.0.0.1 -d $(OUT)

# commits build/web (less the test scripts) on top of the gh-pages branch, without touching the working copy
publish: export GIT_INDEX_FILE := $(CURDIR)/build/pages.index
publish: all
	@touch $(OUT)/.nojekyll
	git fetch -q origin
	git read-tree --empty
	git --git-dir=$(CURDIR)/.git --work-tree=$(CURDIR)/$(OUT) add -A
	git rm -q --cached --ignore-unmatch shots.js the-quitness/play.js yurikamome/routes.js
	parent=$$(git rev-parse -q --verify origin/gh-pages) || true; \
	commit=$$(git commit-tree $$(git write-tree) $${parent:+-p $$parent} -m "Publish games") && \
	git push origin $$commit:refs/heads/gh-pages

clean:
	rm -rf build
