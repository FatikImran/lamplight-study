#include "CrownExpressGame.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyAtmosphere.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/ConstructorHelpers.h"

namespace
{
    constexpr double TileLength = 8400.0;
    constexpr double Speed = 3300.0;
    constexpr double AdvanceDistance = 2805.0;
}

ACrownExpressTrain::ACrownExpressTrain()
{
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Carriage"));
    RootComponent->SetMobility(EComponentMobility::Movable);
    PrimaryActorTick.bCanEverTick = true;

    static ConstructorHelpers::FObjectFinder<UStaticMesh> FindCube(TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> FindSphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> FindCone(TEXT("/Engine/BasicShapes/Cone.Cone"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> FindCylinder(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    static ConstructorHelpers::FObjectFinder<UMaterialInterface> FindMaterial(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    Cube = FindCube.Object;
    Sphere = FindSphere.Object;
    Cone = FindCone.Object;
    Cylinder = FindCylinder.Object;
    BaseMaterial = FindMaterial.Object;
}

void ACrownExpressTrain::BeginPlay()
{
    Super::BeginPlay();
    BuildCarriage();
    BuildLandscape();
    BuildPlatform();
    LightCarriage();
}

UInstancedStaticMeshComponent* ACrownExpressTrain::Batch(USceneComponent* Parent, const FName Name,
    UStaticMesh* Mesh, const FLinearColor& Color, bool bCastShadows)
{
    auto* Component = NewObject<UInstancedStaticMeshComponent>(this, Name);
    AddInstanceComponent(Component);
    Component->SetupAttachment(Parent);
    Component->SetMobility(EComponentMobility::Movable);
    Component->SetStaticMesh(Mesh);
    Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
    Component->SetCanEverAffectNavigation(false);
    Component->SetGenerateOverlapEvents(false);
    Component->SetCastShadow(bCastShadows);
    if (BaseMaterial)
    {
        auto* Material = UMaterialInstanceDynamic::Create(BaseMaterial, Component);
        Material->SetVectorParameterValue(TEXT("Color"), Color);
        Component->SetMaterial(0, Material);
    }
    Component->RegisterComponent();
    return Component;
}

void ACrownExpressTrain::Shape(UInstancedStaticMeshComponent* Batch, const FVector& Position,
    const FVector& Size, const FRotator& Rotation)
{
    Batch->AddInstance(FTransform(Rotation, Position, Size / 100.0));
}

void ACrownExpressTrain::BuildCarriage()
{
    auto* Shell = Batch(RootComponent, TEXT("CarriageWall"), Cube, FLinearColor(.21f,.135f,.10f));
    auto* Panel = Batch(RootComponent, TEXT("OiledWalnut"), Cube, FLinearColor(.32f,.20f,.13f));
    auto* Trim = Batch(RootComponent, TEXT("SatinBrass"), Cube, FLinearColor(.61f,.45f,.23f));
    auto* Ceiling = Batch(RootComponent, TEXT("LinenCeiling"), Cube, FLinearColor(.59f,.53f,.39f));
    auto* Floor = Batch(RootComponent, TEXT("CarriageFloor"), Cube, FLinearColor(.22f,.17f,.14f));
    auto* Runner = Batch(RootComponent, TEXT("AisleRunner"), Cube, FLinearColor(.32f,.12f,.13f));
    auto* Seat = Batch(RootComponent, TEXT("DeepTealUpholstery"), Cube, FLinearColor(.074f,.21f,.225f));
    auto* Stitch = Batch(RootComponent, TEXT("TealPiping"), Cube, FLinearColor(.16f,.32f,.34f), false);
    auto* Cloth = Batch(RootComponent, TEXT("HeadrestSlip"), Cube, FLinearColor(.74f,.68f,.52f));
    auto* Dark = Batch(RootComponent, TEXT("Steelwork"), Cube, FLinearColor(.075f,.067f,.08f));
    auto* Lamp = Batch(RootComponent, TEXT("OpalFixtures"), Cube, FLinearColor(.95f,.79f,.51f), false);
    auto* Paper = Batch(RootComponent, TEXT("Notebook"), Cube, FLinearColor(.80f,.72f,.54f), false);
    auto* Ceramic = Batch(RootComponent, TEXT("Ceramic"), Cylinder, FLinearColor(.71f,.66f,.51f), false);
    auto* Coffee = Batch(RootComponent, TEXT("Coffee"), Cylinder, FLinearColor(.16f,.087f,.056f), false);

    Shape(Floor, { 215, 0, -6 }, { 2320, 350, 12 });
    Shape(Ceiling, { 215, 0, 256 }, { 2320, 346, 12 });
    Shape(Runner, { 215, 0, .8 }, { 2300, 66, 1.5 });
    for (const double Y : { -35.5, 35.5 })
    {
        Shape(Trim, { 215, Y, .7 }, { 2300, 2, 1.3 });
    }
    for (int Section = -3; Section <= 4; ++Section)
    {
        const double X = Section * 276.0;
        for (const double Y : { -171.0, 171.0 })
        {
            Shape(Shell, { X, Y, 42 }, { 276, 10, 84 });
            Shape(Ceiling, { X, Y, 226 }, { 276, 10, 54 });
            Shape(Panel, { X, Y, 89 }, { 276, 17, 12 });
            Shape(Trim, { X, Y, 97 }, { 276, 12, 2.5 });
            Shape(Trim, { X, Y, 198 }, { 276, 10, 4 });
            Shape(Shell, { X - 120, Y, 147 }, { 36, 12, 105 });
            Shape(Trim, { X - 100, Y, 148 }, { 4, 14, 106 });
            Shape(Trim, { X + 23, Y, 148 }, { 3.4, 13, 104 });
            Shape(Panel, { X, Y * .96, 43 }, { 230, 2.2, 52 });
            Shape(Trim, { X, Y * .95, 22 }, { 232, 2, 1.3 });
            Shape(Trim, { X, Y * .95, 67 }, { 232, 2, 1.3 });
            Shape(Ceiling, { X, Y * .84, 236 }, { 276, 28, 4 }, FRotator(0, 0, Y < 0 ? -23 : 23));
            Shape(Panel, { X, Y * .74, 224 }, { 207, 36, 3.8 });
            for (int Join = 0; Join < 9; ++Join)
            {
                Shape(Dark, { X - 122 + Join * 29.0, Y * .61, .1 }, { .8, 113, .3 });
            }
        }
        Shape(Trim, { X + 65, 0, 246 }, { 124, 22, 3.2 });
        Shape(Lamp, { X + 65, 0, 244 }, { 114, 16, 4.0 });
    }

    const auto AddSeat = [&](double X, double Y, double Facing)
    {
        Shape(Seat, { X, Y, 47 }, { 59, 103, 18 });
        Shape(Seat, { X + Facing * 28, Y, 92 }, { 14, 105, 98 }, FRotator(7 * Facing, 0, 0));
        Shape(Cloth, { X + Facing * 27, Y, 127 }, { 18, 72, 23 }, FRotator(7 * Facing, 0, 0));
        Shape(Stitch, { X, Y, 56.4 }, { 53, 104, 1.8 });
        for (const double Side : { -1.0, 1.0 })
        {
            Shape(Dark, { X - 10, Y + 35 * Side, 19 }, { 9, 8, 39 });
            Shape(Dark, { X + 17, Y + 35 * Side, 19 }, { 9, 8, 39 });
            Shape(Panel, { X - 5 * Facing, Y + 49 * Side, 67 }, { 60, 9, 7 });
            Shape(Stitch, { X + Facing * 25, Y + 50 * Side, 93 }, { 14.7, 2, 89 }, FRotator(7 * Facing, 0, 0));
        }
    };
    for (int Bay = -3; Bay <= 4; ++Bay)
    {
        const double X = Bay * 276.0;
        for (const double Y : { -103.0, 103.0 })
        {
            AddSeat(X - 37, Y, -1);
            AddSeat(X + 177, Y, 1);
            Shape(Panel, { X + 76, Y, 75 }, { 69, 115, 6.5 });
            Shape(Trim, { X + 76, Y, 72 }, { 71, 117, 1.6 });
            Shape(Dark, { X + 77, Y * 1.34, 38 }, { 8, 8, 73 });
        }
    }
    Shape(Paper, { 78, -127, 79 }, { 30, 22, 1.3 }, FRotator(0,-12,0));
    for (int Line = 0; Line < 5; ++Line)
    {
        Shape(Panel, { 68 + 4.2 * Line, -127, 79.8 }, { .4, 15 - Line, .15 }, FRotator(0,-12,0));
    }
    Shape(Ceramic, { 81, -70, 79 }, { 16, 16, 1.8 });
    Shape(Ceramic, { 81, -70, 84 }, { 9, 9, 9 });
    Shape(Coffee, { 81, -70, 88.6 }, { 7, 7, .2 });

    for (const double X : { -942.0, 1341.0 })
    {
        Shape(Shell, { X, 0, 127 }, { 12, 347, 253 });
        Shape(Trim, { X, 0, 110 }, { 14, 109, 218 });
        Shape(Dark, { X, 0, 110 }, { 15, 100, 209 });
        Shape(Panel, { X, 0, 109 }, { 16, 91, 206 });
        Shape(Cloth, { X, 0, 155 }, { 17, 56, 66 });
        Shape(Trim, { X, -32, 96 }, { 21, 5, 22 });
    }
}

void ACrownExpressTrain::BuildLandscape()
{
    auto* Land = Batch(RootComponent, TEXT("Valley"), Cube, FLinearColor(.24f,.30f,.235f), false);
    auto* Ridge = Batch(RootComponent, TEXT("LayeredRidges"), Sphere, FLinearColor(.28f,.36f,.32f), false);
    auto* Far = Batch(RootComponent, TEXT("DistantHills"), Sphere, FLinearColor(.44f,.51f,.51f), false);
    Shape(Land, { 0, 0, -151 }, { 150000, 122000, 100 });
    for (const double Side : { -1.0, 1.0 })
    {
        for (int RidgeIndex = -6; RidgeIndex <= 6; ++RidgeIndex)
        {
            const double X = RidgeIndex * 5700;
            Shape(Ridge, { X, Side * (9800 + 630 * (RidgeIndex & 3)), 5 },
                { 12400, 7600, 3000.0 + 240 * (RidgeIndex & 3) });
            Shape(Far, { X * 1.8, Side * (19700 + 2100 * (RidgeIndex & 1)), 100 },
                { 18700, 12000, 5100.0 + 640 * (RidgeIndex & 7) });
        }
    }
    for (int Index = 0; Index < 5; ++Index)
    {
        auto* Tile = NewObject<USceneComponent>(this);
        AddInstanceComponent(Tile);
        Tile->SetupAttachment(RootComponent);
        Tile->SetMobility(EComponentMobility::Movable);
        Tile->RegisterComponent();
        Tile->SetRelativeLocation({ (Index - 2) * TileLength, 0, 0 });
        LandscapeTiles.Add(Tile);

        auto* Gravel = Batch(Tile, *FString::Printf(TEXT("Ballast%d"), Index), Cube, FLinearColor(.32f,.29f,.26f), false);
        auto* Rails = Batch(Tile, *FString::Printf(TEXT("Rails%d"), Index), Cube, FLinearColor(.54f,.51f,.44f), false);
        auto* Ties = Batch(Tile, *FString::Printf(TEXT("Sleepers%d"), Index), Cube, FLinearColor(.25f,.18f,.13f), false);
        auto* Trunks = Batch(Tile, *FString::Printf(TEXT("Trunks%d"), Index), Cylinder, FLinearColor(.28f,.23f,.17f), false);
        auto* Pines = Batch(Tile, *FString::Printf(TEXT("Needles%d"), Index), Cone, FLinearColor(.16f,.31f,.22f), false);
        auto* Brush = Batch(Tile, *FString::Printf(TEXT("Brush%d"), Index), Sphere, FLinearColor(.25f,.37f,.24f), false);
        Shape(Gravel, { TileLength / 2, 0, -93 }, { TileLength, 340, 16 });
        for (const double Y : { -73.0, 73.0 }) Shape(Rails, { TileLength / 2, Y, -76 }, { TileLength, 6, 7 });
        for (int Tie = 0; Tie < 70; ++Tie) Shape(Ties, { 60 + Tie * 120.0, 0, -83 }, { 23, 223, 9 });
        FRandomStream Random(8031);
        for (const double Side : { -1.0, 1.0 })
        {
            for (int Tree = 0; Tree < 29; ++Tree)
            {
                const double X = 190 + Tree * 277 + Random.FRandRange(-52, 52);
                const double Y = Side * Random.FRandRange(485, 4080);
                const double H = Random.FRandRange(260, 820);
                Shape(Trunks, { X, Y, -98 + H * .29 }, { 23, 23, H * .58 });
                for (int Layer = 0; Layer < 3; ++Layer)
                {
                    const double W = H * (.49 - Layer * .11);
                    Shape(Pines, { X, Y, -95 + H * (.49 + Layer * .20) }, { W, W, H * .50 });
                }
                Shape(Brush, { X + 79, Y + 87, -27 }, { 180, 191, 151 });
            }
            for (int Post = 0; Post < 7; ++Post)
            {
                const double X = 460 + Post * 1200;
                Shape(Ties, { X, Side * 291, -17 }, { 11, 9, 151 });
                Shape(Rails, { X, Side * 291, 51 }, { 23, 14, 15 });
            }
        }
    }
}

void ACrownExpressTrain::LightCarriage()
{
    GetWorld()->SpawnActor<ASkyAtmosphere>(FVector::ZeroVector, FRotator::ZeroRotator);
    if (auto* Sun = GetWorld()->SpawnActor<ADirectionalLight>(FVector::ZeroVector, FRotator(-25, 108, 0)))
    {
        if (auto* Light = Sun->FindComponentByClass<UDirectionalLightComponent>())
        {
            Light->SetMobility(EComponentMobility::Movable);
            Light->SetIntensity(9.0f);
            Light->SetLightColor(FLinearColor(1.0f,.84f,.68f));
            Light->SetAtmosphereSunLight(true);
        }
    }
    if (auto* Sky = GetWorld()->SpawnActor<ASkyLight>(FVector(0, 0, 3600), FRotator::ZeroRotator))
    {
        if (auto* Light = Sky->FindComponentByClass<USkyLightComponent>())
        {
            Light->SetMobility(EComponentMobility::Movable);
            Light->SetIntensity(.77f);
            Light->RecaptureSky();
        }
    }
    if (auto* Fog = GetWorld()->SpawnActor<AExponentialHeightFog>(FVector(0, 0, -75), FRotator::ZeroRotator))
    {
        if (auto* Layer = Fog->FindComponentByClass<UExponentialHeightFogComponent>())
        {
            Layer->SetFogDensity(.025f);
            Layer->SetStartDistance(1600.0f);
            Layer->SetFogInscatteringColor(FLinearColor(.44f,.55f,.63f));
        }
    }

    for (int Index = -2; Index <= 4; ++Index)
    {
        auto* Lamp = NewObject<UPointLightComponent>(this);
        AddInstanceComponent(Lamp);
        Lamp->SetupAttachment(RootComponent);
        Lamp->SetMobility(EComponentMobility::Movable);
        Lamp->SetRelativeLocation({ 65 + Index * 276.0, 0, 221 });
        Lamp->SetIntensity(470.f);
        Lamp->SetAttenuationRadius(284.f);
        Lamp->SetLightColor(FLinearColor(1.0f,.77f,.52f));
        Lamp->SetCastShadows(false);
        Lamp->RegisterComponent();
    }
}

void ACrownExpressTrain::Advance()
{
    SceneryTravelLeft = FMath::Min(SceneryTravelLeft + AdvanceDistance, AdvanceDistance * 3);
}

void ACrownExpressTrain::BuildPlatform()
{
    Platform = NewObject<USceneComponent>(this, TEXT("CrownStation"));
    AddInstanceComponent(Platform);
    Platform->SetupAttachment(RootComponent);
    Platform->SetMobility(EComponentMobility::Movable);
    Platform->RegisterComponent();
    auto* Stone = Batch(Platform, TEXT("StationStone"), Cube, FLinearColor(.50f,.43f,.34f));
    auto* Timber = Batch(Platform, TEXT("StationTimber"), Cube, FLinearColor(.33f,.20f,.15f));
    auto* Edge = Batch(Platform, TEXT("StationEdge"), Cube, FLinearColor(.81f,.63f,.35f));
    Shape(Stone, { 245, -500, -89 }, { 1820, 540, 99 });
    Shape(Edge, { 245, -238, -38 }, { 1820, 12, 4 });
    Shape(Timber, { 245, -762, 256 }, { 1820, 220, 16 });
    for (int Bay = -5; Bay <= 6; ++Bay)
    {
        Shape(Timber, { Bay * 145.0, -654, 101 }, { 13, 13, 278 });
        Shape(Edge, { Bay * 145.0, -654, 236 }, { 32, 31, 8 });
    }
    Platform->SetVisibility(false, true);
}

void ACrownExpressTrain::ShowPlatform()
{
    if (Platform) Platform->SetVisibility(true, true);
}

void ACrownExpressTrain::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    if (SceneryTravelLeft <= 0) return;
    const double AdvanceNow = FMath::Min(SceneryTravelLeft, Speed * DeltaSeconds);
    SceneryTravelLeft -= AdvanceNow;
    SceneryOffset = FMath::Fmod(SceneryOffset + AdvanceNow, TileLength);
    for (int32 Index = 0; Index < LandscapeTiles.Num(); ++Index)
    {
        LandscapeTiles[Index]->SetRelativeLocation({ (Index - 2) * TileLength - SceneryOffset, 0, 0 });
    }
}
