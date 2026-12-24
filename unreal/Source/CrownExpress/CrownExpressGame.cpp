#include "CrownExpressGame.h"

#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Components/InputComponent.h"
#include "Dom/JsonObject.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, CrownExpress, "CrownExpress");

namespace
{
    constexpr TCHAR SaveSlot[] = TEXT("CrownExpress-Quest3");
    constexpr int32 LocalUser = 0;
    constexpr double JourneyKm = 120.0;
    const FVector SeatEye(0, -100, 130);

    int64 NowMilliseconds()
    {
        return FDateTime::UtcNow().GetTicks() / ETimespan::TicksPerMillisecond;
    }
}

ACrownExpressMode::ACrownExpressMode()
{
    PlayerControllerClass = ACrownExpressController::StaticClass();
    HUDClass = ACrownExpressHUD::StaticClass();
    DefaultPawnClass = nullptr;
}

void ACrownExpressController::BeginPlay()
{
    Super::BeginPlay();
    if (!IsLocalController()) return;

    bAutoManageActiveCameraTarget = false;
    Train = GetWorld()->SpawnActor<ACrownExpressTrain>(FVector::ZeroVector, FRotator::ZeroRotator);
    ViewCamera = GetWorld()->SpawnActor<ACameraActor>(SeatEye, FRotator(ViewPitch, ViewYaw, 0));
    if (ViewCamera)
    {
        ViewCamera->GetCameraComponent()->SetFieldOfView(83.0f);
        SetViewTarget(ViewCamera);
    }

    LoadDeck();
    LoadReview();
    CaptureLook();
}

void ACrownExpressController::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (ActiveCard == INDEX_NONE && Queue.Mastered() < Queue.Size()) SelectNext();
}

void ACrownExpressController::SetupInputComponent()
{
    Super::SetupInputComponent();
    InputComponent->BindAxis("CrownLookYaw", this, &ACrownExpressController::LookYaw);
    InputComponent->BindAxis("CrownLookPitch", this, &ACrownExpressController::LookPitch);
    InputComponent->BindKey(EKeys::SpaceBar, IE_Pressed, this, &ACrownExpressController::Flip);
    InputComponent->BindKey(EKeys::One, IE_Pressed, this, &ACrownExpressController::Again);
    InputComponent->BindKey(EKeys::Two, IE_Pressed, this, &ACrownExpressController::GotIt);
    InputComponent->BindKey(EKeys::Enter, IE_Pressed, this, &ACrownExpressController::FinishReview);
    InputComponent->BindKey(EKeys::H, IE_Pressed, this, &ACrownExpressController::ToggleTuck);
    InputComponent->BindKey(EKeys::R, IE_Pressed, this, &ACrownExpressController::CenterLook);
    InputComponent->BindKey(EKeys::Escape, IE_Pressed, this, &ACrownExpressController::ReleaseLook);
    InputComponent->BindKey(EKeys::LeftMouseButton, IE_Pressed, this, &ACrownExpressController::CaptureLook);
    InputComponent->BindKey(EKeys::Q, IE_Pressed, this, &ACrownExpressController::Quit);
}

void ACrownExpressController::LoadDeck()
{
    const FString Path = FPaths::Combine(FPaths::ProjectContentDir(), TEXT("Deck"), TEXT("missed-vocab.json"));
    FString Json;
    if (!FFileHelper::LoadFileToString(Json, *Path))
    {
        DeckError = TEXT("No deck found. Run Tools/export-deck.mjs from the project folder.");
        return;
    }

    TSharedPtr<FJsonObject> Root;
    double Schema = 0;
    const TArray<TSharedPtr<FJsonValue>>* Values = nullptr;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Json), Root) || !Root.IsValid() ||
        !Root->TryGetNumberField(TEXT("schema"), Schema) || Schema != 1 ||
        !Root->TryGetArrayField(TEXT("cards"), Values) || !Values || Values->IsEmpty())
    {
        DeckError = TEXT("The deck file is invalid or empty. Re-export the browser deck.");
        return;
    }

    TArray<FCrownCard> LoadedDeck;
    TMap<FString, int32> LoadedIndex;
    for (const TSharedPtr<FJsonValue>& Value : *Values)
    {
        const auto Object = Value.IsValid() && Value->Type == EJson::Object ? Value->AsObject() : nullptr;
        FCrownCard Card;
        const TArray<TSharedPtr<FJsonValue>>* SenseValues = nullptr;
        if (!Object.IsValid() || !Object->TryGetStringField(TEXT("id"), Card.Id) || Card.Id.TrimStartAndEnd().IsEmpty() ||
            LoadedIndex.Contains(Card.Id) || !Object->TryGetStringField(TEXT("word"), Card.Word) ||
            Card.Word.TrimStartAndEnd().IsEmpty() || !Object->TryGetArrayField(TEXT("senses"), SenseValues) ||
            !SenseValues || SenseValues->IsEmpty())
        {
            DeckError = TEXT("A flashcard has a missing or duplicate headword. Re-export the browser deck.");
            return;
        }
        for (const auto& SenseValue : *SenseValues)
        {
            const auto SenseObject = SenseValue.IsValid() && SenseValue->Type == EJson::Object ? SenseValue->AsObject() : nullptr;
            FCrownSense Sense;
            if (!SenseObject.IsValid() || !SenseObject->TryGetStringField(TEXT("meaning"), Sense.Meaning) ||
                !SenseObject->TryGetStringField(TEXT("example"), Sense.Example) ||
                Sense.Meaning.TrimStartAndEnd().IsEmpty() || Sense.Example.TrimStartAndEnd().IsEmpty())
            {
                DeckError = TEXT("A flashcard has a missing meaning or example. Re-export the browser deck.");
                return;
            }
            Card.Senses.Add(MoveTemp(Sense));
        }
        LoadedIndex.Add(Card.Id, LoadedDeck.Num());
        LoadedDeck.Add(MoveTemp(Card));
    }
    CardById = MoveTemp(LoadedIndex);
    Deck = MoveTemp(LoadedDeck);
    Queue.Reset(Deck.Num());
}

void ACrownExpressController::LoadReview()
{
    if (Deck.IsEmpty()) return;
    const auto* Saved = Cast<UCrownExpressSave>(UGameplayStatics::LoadGameFromSlot(SaveSlot, LocalUser));
    if (Saved)
    {
        Queue.RestoreTurn(Saved->Turn);
        for (const FString& Id : Saved->Mastered)
        {
            if (const int32* Index = CardById.Find(Id)) Queue.Restore(*Index, { true, 0, 0 });
        }
        for (const auto& Retry : Saved->RetryById)
        {
            const int32* Index = CardById.Find(Retry.Key);
            if (Index && !Queue.Card(*Index).Mastered && Retry.Value.Turn > 0 && Retry.Value.AtMs > 0)
            {
                Queue.Restore(*Index, { false, Retry.Value.Turn, Retry.Value.AtMs });
            }
        }
        if (const int32* Index = CardById.Find(Saved->ActiveId); Index && Queue.Eligible(*Index, NowMilliseconds()))
        {
            ActiveCard = *Index;
        }
        bArrived = Saved->bArrived && Queue.Mastered() == Queue.Size();
    }
    if (ActiveCard == INDEX_NONE) SelectNext();
    if (Train && Queue.Mastered() == Queue.Size()) Train->ShowPlatform();
}

void ACrownExpressController::SaveReview()
{
    auto* Saved = Cast<UCrownExpressSave>(UGameplayStatics::CreateSaveGameObject(UCrownExpressSave::StaticClass()));
    if (!Saved)
    {
        bSaveFailed = true;
        return;
    }
    Saved->Turn = Queue.CurrentTurn();
    Saved->bArrived = bArrived;
    if (const FCrownCard* Card = CurrentCard()) Saved->ActiveId = Card->Id;
    for (int32 Index = 0; Index < Deck.Num(); ++Index)
    {
        const auto& State = Queue.Card(Index);
        if (State.Mastered) Saved->Mastered.Add(Deck[Index].Id);
        else if (State.RetryAfterMs > 0)
        {
            FCrownSavedRetry Retry;
            Retry.Turn = State.RetryAfterTurn;
            Retry.AtMs = State.RetryAfterMs;
            Saved->RetryById.Add(Deck[Index].Id, Retry);
        }
    }
    bSaveFailed = !UGameplayStatics::SaveGameToSlot(Saved, SaveSlot, LocalUser);
}

void ACrownExpressController::SelectNext()
{
    bRevealed = false;
    ActiveCard = Queue.Next(NowMilliseconds());
}

const FCrownCard* ACrownExpressController::CurrentCard() const
{
    return Deck.IsValidIndex(ActiveCard) ? &Deck[ActiveCard] : nullptr;
}

void ACrownExpressController::Flip()
{
    if (!bTucked && CurrentCard()) bRevealed = !bRevealed;
}

void ACrownExpressController::Rate(bool bRecalled)
{
    if (bTucked || !bRevealed || !Queue.Rate(ActiveCard, bRecalled, NowMilliseconds())) return;
    if (bRecalled && Train)
    {
        Train->Advance();
        if (Queue.Mastered() == Queue.Size()) Train->ShowPlatform();
    }
    SelectNext();
    SaveReview();
}

void ACrownExpressController::FinishReview()
{
    if (Queue.Size() > 0 && Queue.Mastered() == Queue.Size() && !bArrived)
    {
        bArrived = true;
        SaveReview();
    }
}

void ACrownExpressController::Quit()
{
    if (!bLooking) UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
}

FString ACrownExpressController::ReviewStatus() const
{
    if (Queue.Size() == 0) return TEXT("Awaiting flashcards");
    if (bArrived) return TEXT("Arrived at Crown Station");
    if (Queue.Mastered() == Queue.Size()) return TEXT("At the platform");
    const double Remaining = JourneyKm * (1.0 - static_cast<double>(Queue.Mastered()) / Queue.Size());
    return FString::Printf(TEXT("%.1f km remaining"), Remaining);
}

void ACrownExpressController::CaptureLook()
{
    bLooking = true;
    bShowMouseCursor = false;
    SetInputMode(FInputModeGameOnly().SetConsumeCaptureMouseDown(false));
}

void ACrownExpressController::ReleaseLook()
{
    bLooking = false;
    bShowMouseCursor = true;
    FInputModeGameAndUI Mode;
    Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
    Mode.SetHideCursorDuringCapture(false);
    SetInputMode(Mode);
}

void ACrownExpressController::LookYaw(float Amount)
{
    if (bLooking && Amount != 0)
    {
        ViewYaw = FMath::Clamp(ViewYaw + Amount * 0.17f, -98.0f, 58.0f);
        UpdateCamera();
    }
}

void ACrownExpressController::LookPitch(float Amount)
{
    if (bLooking && Amount != 0)
    {
        ViewPitch = FMath::Clamp(ViewPitch + Amount * 0.17f, -37.0f, 32.0f);
        UpdateCamera();
    }
}

void ACrownExpressController::CenterLook()
{
    ViewYaw = -52;
    ViewPitch = -3;
    UpdateCamera();
}

void ACrownExpressController::UpdateCamera()
{
    if (ViewCamera) ViewCamera->SetActorRotation(FRotator(ViewPitch, ViewYaw, 0));
}

TArray<FString> ACrownExpressHUD::Wrap(const FString& Text, float Width, float Scale)
{
    TArray<FString> Words;
    Text.ParseIntoArrayWS(Words);
    TArray<FString> Lines;
    FString Line;
    for (const FString& Word : Words)
    {
        const FString Candidate = Line.IsEmpty() ? Word : Line + TEXT(" ") + Word;
        float MeasuredWidth = 0;
        float MeasuredHeight = 0;
        GetTextSize(Candidate, MeasuredWidth, MeasuredHeight, GEngine->GetMediumFont(), Scale);
        if (MeasuredWidth > Width && !Line.IsEmpty())
        {
            Lines.Add(MoveTemp(Line));
            Line = Word;
        }
        else Line = Candidate;
    }
    if (!Line.IsEmpty()) Lines.Add(MoveTemp(Line));
    return Lines;
}

void ACrownExpressHUD::DrawCenteredText(const FString& Text, float CenterX, float Y, float Scale, const FLinearColor& Color)
{
    float Width = 0;
    float Height = 0;
    UFont* Font = GEngine->GetMediumFont();
    GetTextSize(Text, Width, Height, Font, Scale);
    DrawText(Text, Color, CenterX - Width / 2, Y, Font, Scale, false);
}

void ACrownExpressHUD::DrawHUD()
{
    Super::DrawHUD();
    const auto* Player = Cast<ACrownExpressController>(GetOwningPlayerController());
    if (!Player || !Canvas || !GEngine) return;
    const float Width = Canvas->ClipX;
    const float Height = Canvas->ClipY;
    const float Unit = FMath::Clamp(FMath::Min(Width / 1280.0f, Height / 720.0f), .66f, 1.65f);
    const float Center = Width * .5f;
    const FLinearColor Evening(.055f, .049f, .072f, .92f);
    const FLinearColor Gold(.96f, .79f, .51f);
    const FLinearColor Paper(.89f, .76f, .57f);
    const FLinearColor Ink(.18f, .11f, .09f);
    const FString Progress = FString::Printf(TEXT("%d / %d recalled"), Player->MasteredCount(), Player->CardCount());

    const float StatusWidth = FMath::Min(Width - 24, 274 * Unit);
    DrawRect(Evening, (Width - StatusWidth) / 2, 18 * Unit, StatusWidth, 71 * Unit);
    DrawCenteredText(TEXT("C R O W N   E X P R E S S"), Center, 26 * Unit, .83f * Unit, Gold);
    DrawCenteredText(Player->ReviewStatus(), Center, 48 * Unit, 1.14f * Unit, FLinearColor::White);
    DrawCenteredText(Progress, Center, 68 * Unit, .76f * Unit, Gold);

    if (!Player->IsLooking())
    {
        DrawRect(Evening, Center - 165 * Unit, 100 * Unit, 330 * Unit, 28 * Unit);
        DrawCenteredText(TEXT("Click to look around     Q  Quit"), Center, 106 * Unit, .90f * Unit, Gold);
    }
    if (Player->SaveFailed())
    {
        DrawCenteredText(TEXT("Progress could not be saved on this device."), Center, 138 * Unit, .85f * Unit, Gold);
    }
    if (Player->IsTucked())
    {
        DrawCenteredText(TEXT("H  Bring back cards     R  Center view     Esc  Release mouse"),
            Center, Height - 34 * Unit, .83f * Unit, FLinearColor::White);
        return;
    }

    const FCrownCard* Card = Player->CurrentCard();
    FString Word = Card ? Card->Word : Player->ErrorText().IsEmpty() ?
        (Player->MasteredCount() == Player->CardCount() ? TEXT("Crown Station") : TEXT("Give it a moment")) : TEXT("Deck unavailable");
    FString Controls = TEXT("Space  Flip     H  Tuck card     R  Center view     Esc  Release mouse");
    TArray<FString> Body;
    if (Card && Player->IsRevealed())
    {
        Controls = TEXT("1  Again     2  Got it     Space  Hide answer     H  Tuck card");
        for (const auto& Sense : Card->Senses)
        {
            if (!Body.IsEmpty()) Body.Add(FString());
            Body.Add(Sense.Meaning);
            Body.Add(Sense.Example);
        }
    }
    else if (!Card)
    {
        if (!Player->ErrorText().IsEmpty()) Body.Add(Player->ErrorText());
        else if (Player->MasteredCount() < Player->CardCount()) Body.Add(TEXT("A missed word will return shortly."));
        else Body.Add(Player->HasArrived() ? TEXT("Review complete. Your progress has been saved.") : TEXT("Enter   Finish review"));
    }

    const float CardWidth = FMath::Min(820 * Unit, Width - 44 * Unit);
    float TextScale = 1.02f * Unit;
    TArray<FString> Lines;
    for (;;)
    {
        Lines.Reset();
        for (const FString& Paragraph : Body)
        {
            if (Paragraph.IsEmpty()) Lines.Add(FString());
            else Lines.Append(Wrap(Paragraph, CardWidth - 56 * Unit, TextScale));
        }
        if (Lines.Num() * 21 * TextScale < Height * .42f || TextScale <= .54f * Unit) break;
        TextScale -= .08f * Unit;
    }

    const float CardLeft = Center - CardWidth / 2;
    const float CardHeight = (98 * Unit) + Lines.Num() * 21 * TextScale;
    const float Top = Height - CardHeight - 56 * Unit;
    DrawRect(FLinearColor(.035f, .024f, .033f, .76f), CardLeft + 5 * Unit, Top + 8 * Unit, CardWidth, CardHeight);
    DrawRect(Paper * .80f, CardLeft - 3 * Unit, Top - 3 * Unit, CardWidth + 6 * Unit, CardHeight + 5 * Unit);
    DrawRect(Paper, CardLeft, Top, CardWidth, CardHeight);
    DrawRect(FLinearColor(.57f,.39f,.23f), CardLeft + 19 * Unit, Top + 15 * Unit, CardWidth - 38 * Unit, 1 * Unit);
    DrawCenteredText(Word, Center, Top + 28 * Unit, 1.68f * Unit, Ink);
    float Y = Top + 64 * Unit;
    for (const FString& Line : Lines)
    {
        DrawText(Line, Ink, CardLeft + 28 * Unit, Y, GEngine->GetMediumFont(), TextScale, false);
        Y += 21 * TextScale;
    }
    DrawCenteredText(Controls, Center, Height - 33 * Unit, .86f * Unit, FLinearColor::White);
}
