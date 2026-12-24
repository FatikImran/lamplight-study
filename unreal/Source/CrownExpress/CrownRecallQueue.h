#pragma once

#include <cstdint>
#include <vector>

class FCrownRecallQueue
{
public:
    struct FCardState
    {
        bool Mastered = false;
        std::int64_t RetryAfterTurn = 0;
        std::int64_t RetryAfterMs = 0;
    };

    void Reset(int Count)
    {
        Cards.assign(Count > 0 ? Count : 0, FCardState{});
        Turn = 0;
        MasteredCount = 0;
    }

    bool Valid(int Index) const { return Index >= 0 && Index < static_cast<int>(Cards.size()); }
    int Size() const { return static_cast<int>(Cards.size()); }
    int Mastered() const { return MasteredCount; }
    std::int64_t CurrentTurn() const { return Turn; }
    void RestoreTurn(std::int64_t SavedTurn) { Turn = SavedTurn >= 0 && SavedTurn < 1000000000 ? SavedTurn : 0; }
    const FCardState& Card(int Index) const { return Cards.at(Index); }

    void Restore(int Index, FCardState State)
    {
        if (!Valid(Index)) return;
        MasteredCount += int(State.Mastered) - int(Cards[Index].Mastered);
        Cards[Index] = State;
    }

    bool Eligible(int Index, std::int64_t NowMs) const
    {
        if (!Valid(Index) || Cards[Index].Mastered) return false;
        const auto& State = Cards[Index];
        return Turn >= State.RetryAfterTurn || NowMs >= State.RetryAfterMs;
    }

    int Next(std::int64_t NowMs) const
    {
        int FirstUnseen = -1;
        for (int Index = 0; Index < Size(); ++Index)
        {
            if (!Eligible(Index, NowMs)) continue;
            if (Cards[Index].RetryAfterMs > 0) return Index;
            if (FirstUnseen < 0) FirstUnseen = Index;
        }
        return FirstUnseen;
    }

    bool Rate(int Index, bool Recalled, std::int64_t NowMs)
    {
        if (!Eligible(Index, NowMs)) return false;
        ++Turn;
        if (Recalled) Restore(Index, { true, 0, 0 });
        else Restore(Index, { false, Turn + 4, NowMs + 15000 });
        return true;
    }

private:
    std::vector<FCardState> Cards;
    std::int64_t Turn = 0;
    int MasteredCount = 0;
};
