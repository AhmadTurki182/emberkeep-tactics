# Emberkeep Tactics

![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/AhmadTurki182/emberkeep-tactics/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/AhmadTurki182/emberkeep-tactics/reward.svg)

A turn-based tactics battle for the [make.fun bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600): lead the four Emberkeep Wardens across three maps, drive the Ashen Horde from the gate, and hold the keep.

## How to play

- **Click a warden** to select it. Blue tiles are where it can move; click one to step there.
- **Click a red-ringed enemy** to attack. Hover an enemy first — the panel previews damage, hit chance and expected damage before you strike.
- **Q** casts the active warden's skill (Bulwark Bash, Piercing Shot, Ember Burst, or Mend). Skills have limited uses per map.
- **Space** ends the turn. **Tab** cycles wardens. **M** toggles sound. **Esc** deselects.

## The game

- **Grid tactics on a 12×9 board:** four wardens of four original classes — Vanguard Bram, Ranger Sella, Arcanist Ivo, Mendicant Mira — against five kinds of Ashen Horde: imps, hounds, cultists, brutes and wisps.
- **Terrain that changes the plan:** Emberwood shelters (+15 defence), Cinder Hills steady aim (+10 hit, +1 range), Ashen Water blocks movement and sight, Ember Pits leave defenders exposed.
- **A turn order you can read:** the panel shows every unit's place in the round, fastest first, with acted units dimmed.
- **Feedback on every shot:** a miss says why — shelter in the wood, or a wide shot — with the hit chance and the roll in the battle log.
- **Three maps, one campaign:** Ember Gate, Cinderwood and the Ashen Keep. Wardens carry their wounds onward, mended a little between maps. Win all three to take the keep; lose all four wardens and the keep falls.
- **Deterministic battles:** every roll comes from a seeded RNG. `?autoplay=1&seed=N` plays a full battle on its own; `?shot=cover|combat|range|victory&seed=7` stages the four screenshots. The autopilot wins the whole three-map campaign on 24 of 24 tested seeds (1–24).

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. No build step, no network request, no library — plain static files under `game/`, with synthesised WebAudio sounds and no audio files.
