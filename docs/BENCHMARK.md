# Scored against HeyClicky

[HeyClicky](https://www.heyclicky.com) is a Mac app that also explains things by building a labelled 3D figure on your screen. It is the reason this engine exists, so it is what the engine is measured against.

Scores out of 10, December 2026. Each number is the mean of three judges.

| Subject | ren3d | ren3d, previous version | HeyClicky |
|---|---|---|---|
| Jet engine | **7.2** | 5.2 | 5.8 |
| Heart | **6.8** | 5.0 | 2.7 |
| DNA replication | **6.6** | 5.8 | 3.6 |
| Transistor | 5.5 | 5.5 | 4.7 |
| **Mean** | **6.5** | **5.4** | **4.2** |

## How it was done

- Both apps got the same question for each subject. ren3d's figures were written by Claude Opus 5.5 with the prompt in `src/guide.js`, then checked and corrected once by Ren's own code, which is not in this repo.
- Each figure became a card with three frames, cropped to the figure and brought to the same size and sharpness, under a random code.
- Three AI judges scored the cards without being told which app drew what.

## What it does not show

- Four subjects and three judges is a small test, and the judges were AI models, not people. I ran it myself.
- It scores the whole result: the engine together with the model that wrote the shapes. It is not a speed test or a feature list.
- HeyClicky's figures came from recordings of the app at the time. It may have changed since.
- On the transistor the new version did no better than the previous one. A hidden part of that figure was fixed after the judging and it has not been scored again.
- An earlier round gave ren3d 7.3, but stand-in authors wrote those figures, so that number is not used.

The four figures are in `examples/figures`. ren3d is not affiliated with HeyClicky and contains none of its code or pictures.
