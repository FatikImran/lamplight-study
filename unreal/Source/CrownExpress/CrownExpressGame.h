#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SaveGame.h"
#include "CrownRecallQueue.h"
#include "CrownExpressGame.generated.h"

class ACameraActor;
class USceneComponent;
class UInstancedStaticMeshComponent;
class UStaticMesh;
class UMaterialInterface;

struct FCrownSense
{
    FString Meaning;
    FString Example;
};

struct FCrownCard
{
    FString Id;
    FString Word;
    TArray<FCrownSense> Senses;
};

USTRUCT()
struct FCrownSavedRetry
{
    GENERATED_BODY()

    UPROPERTY() int64 Turn = 0;
    UPROPERTY() int64 AtMs = 0;
};

UCLASS()
class UCrownExpressSave final : public USaveGame
{
    GENERATED_BODY()

public:
    UPROPERTY() TSet<FString> Mastered;
    UPROPERTY() TMap<FString, FCrownSavedRetry> RetryById;
    UPROPERTY() FString ActiveId;
    UPROPERTY() int64 Turn = 0;
    UPROPERTY() bool bArrived = false;
};

UCLASS()
class ACrownExpressTrain final : public AActor
{
    GENERATED_BODY()

public:
    ACrownExpressTrain();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    void Advance();
    void ShowPlatform();

private:
    void BuildCarriage();
    void BuildLandscape();
    void BuildPlatform();
    void LightCarriage();
    UInstancedStaticMeshComponent* Batch(USceneComponent* Parent, const FName Name,
        UStaticMesh* Shape, const FLinearColor& Color, bool bCastShadows = true);
    static void Shape(UInstancedStaticMeshComponent* Batch, const FVector& Position,
        const FVector& Size, const FRotator& Rotation = FRotator::ZeroRotator);

    UPROPERTY() TObjectPtr<UStaticMesh> Cube;
    UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
    UPROPERTY() TObjectPtr<UStaticMesh> Cone;
    UPROPERTY() TObjectPtr<UStaticMesh> Cylinder;
    UPROPERTY() TObjectPtr<UMaterialInterface> BaseMaterial;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> LandscapeTiles;
    UPROPERTY() TObjectPtr<USceneComponent> Platform;
    double SceneryOffset = 0;
    double SceneryTravelLeft = 0;
};

UCLASS()
class ACrownExpressController final : public APlayerController
{
    GENERATED_BODY()

public:
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    const FCrownCard* CurrentCard() const;
    FString ReviewStatus() const;
    FString ErrorText() const { return DeckError; }
    int MasteredCount() const { return Queue.Mastered(); }
    int CardCount() const { return Queue.Size(); }
    bool IsRevealed() const { return bRevealed; }
    bool IsTucked() const { return bTucked; }
    bool IsLooking() const { return bLooking; }
    bool HasArrived() const { return bArrived; }
    bool SaveFailed() const { return bSaveFailed; }

protected:
    virtual void SetupInputComponent() override;

private:
    void LoadDeck();
    void LoadReview();
    void SaveReview();
    void SelectNext();
    void Flip();
    void Rate(bool bRecalled);
    void Again() { Rate(false); }
    void GotIt() { Rate(true); }
    void FinishReview();
    void Quit();
    void ToggleTuck() { bTucked = !bTucked; }
    void CaptureLook();
    void ReleaseLook();
    void LookYaw(float Amount);
    void LookPitch(float Amount);
    void CenterLook();
    void UpdateCamera();

    UPROPERTY() TObjectPtr<ACameraActor> ViewCamera;
    UPROPERTY() TObjectPtr<ACrownExpressTrain> Train;
    TArray<FCrownCard> Deck;
    TMap<FString, int32> CardById;
    FCrownRecallQueue Queue;
    FString DeckError;
    int32 ActiveCard = INDEX_NONE;
    float ViewYaw = -52;
    float ViewPitch = -3;
    bool bRevealed = false;
    bool bTucked = false;
    bool bLooking = false;
    bool bArrived = false;
    bool bSaveFailed = false;
};

UCLASS()
class ACrownExpressHUD final : public AHUD
{
    GENERATED_BODY()

public:
    virtual void DrawHUD() override;

private:
    TArray<FString> Wrap(const FString& Text, float Width, float Scale);
    void DrawCenteredText(const FString& Text, float CenterX, float Y, float Scale, const FLinearColor& Color);
};

UCLASS()
class ACrownExpressMode final : public AGameModeBase
{
    GENERATED_BODY()

public:
    ACrownExpressMode();
};
